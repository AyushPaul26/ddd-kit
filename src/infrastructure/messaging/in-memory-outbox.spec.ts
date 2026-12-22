import { describe, expect, it } from 'vitest';

import { generateIntegrationEvent, type IntegrationEvent } from '../../application/events/integration-event.js';
import type { IOutbox } from '../../application/messages/outbox.js';
import { InMemoryUnitOfWork } from '../persistence/in-memory-unit-of-work.js';
import { UnitOfWorkNotActiveException } from '../persistence/unit-of-work-not-active.exception.js';
import { InMemoryOutbox } from './in-memory-outbox.js';

const OCCURRED_AT = new Date('2026-01-01T00:00:00Z');

function integrationEvent(name: string): IntegrationEvent {
  return generateIntegrationEvent({ name, occurredAt: OCCURRED_AT, payload: { sku: name } });
}

// Compile-time conformance: the in-memory adapter implements its port.
const conformanceUow = new InMemoryUnitOfWork();
const conformanceOutbox: IOutbox = new InMemoryOutbox(conformanceUow);

describe('InMemoryOutbox', () => {
  it('implements the IOutbox port', () => {
    expect(conformanceOutbox).toBeDefined();
  });

  describe('append', () => {
    it('commits the entry atomically with the unit of work: pending only once the run resolves', async () => {
      const uow = new InMemoryUnitOfWork();
      const outbox = new InMemoryOutbox(uow);
      const event = integrationEvent('ORDER_PLACED');

      await uow.run(async () => {
        await outbox.append(event);
        // The append is part of the transaction: nothing is pending while the work runs.
        expect(await outbox.readPending()).toEqual([]);
      });

      const pending = await outbox.readPending();
      expect(pending).toHaveLength(1);
      expect(pending.map((entry) => entry.event)).toEqual([event]);
    });

    it('discards the entry when the unit of work throws, rethrowing the error unchanged', async () => {
      const uow = new InMemoryUnitOfWork();
      const outbox = new InMemoryOutbox(uow);
      const failure = new Error('work failed');

      await expect(
        uow.run(async () => {
          await outbox.append(integrationEvent('ORDER_PLACED'));
          throw failure;
        }),
      ).rejects.toBe(failure);

      expect(await outbox.readPending()).toEqual([]);
    });

    it.each([
      { appender: 'commits', other: 'throws', statuses: ['fulfilled', 'rejected'], pending: ['ORDER_PLACED'] },
      { appender: 'throws', other: 'commits', statuses: ['rejected', 'fulfilled'], pending: [] },
    ])(
      'follows the run that appended when another overlaps: it $appender, the other $other',
      async ({ appender, other, statuses, pending }) => {
        const uow = new InMemoryUnitOfWork();
        const outbox = new InMemoryOutbox(uow);
        const settle = (outcome: string): void => {
          if (outcome === 'throws') throw new Error('work failed');
        };

        const results = await Promise.allSettled([
          uow.run(async () => {
            // Lets the other run start before this one appends.
            await Promise.resolve();
            await outbox.append(integrationEvent('ORDER_PLACED'));
            settle(appender);
          }),
          uow.run(async () => {
            // Keeps this run open until the first one has settled.
            await new Promise((resolve) => setTimeout(resolve, 0));
            settle(other);
          }),
        ]);

        expect(results.map((result) => result.status)).toEqual(statuses);
        expect((await outbox.readPending()).map((entry) => entry.event.name)).toEqual(pending);
      },
    );

    it('throws UnitOfWorkNotActiveException when appending outside an active unit of work', async () => {
      const uow = new InMemoryUnitOfWork();
      const outbox = new InMemoryOutbox(uow);

      await expect(outbox.append(integrationEvent('ORDER_PLACED'))).rejects.toThrow(UnitOfWorkNotActiveException);

      expect(await outbox.readPending()).toEqual([]);
    });

    it('keeps the event by reference and gives each entry a generated id and an appendedAt instant', async () => {
      const uow = new InMemoryUnitOfWork();
      const outbox = new InMemoryOutbox(uow);
      const event = integrationEvent('ORDER_PLACED');

      await uow.run(() => outbox.append(event));

      const [entry] = await outbox.readPending();
      if (entry === undefined) throw new Error('expected exactly one pending entry');
      expect(entry.event).toBe(event);
      expect(typeof entry.id).toBe('string');
      expect(entry.id.length).toBeGreaterThan(0);
      expect(entry.appendedAt).toBeInstanceOf(Date);
      expect(Number.isNaN(entry.appendedAt.getTime())).toBe(false);
    });

    it('gives two entries appended in the same unit distinct ids and keeps the append order', async () => {
      const uow = new InMemoryUnitOfWork();
      const outbox = new InMemoryOutbox(uow);

      await uow.run(async () => {
        await outbox.append(integrationEvent('ORDER_PLACED'));
        await outbox.append(integrationEvent('ORDER_CANCELLED'));
      });

      const pending = await outbox.readPending();
      expect(pending).toHaveLength(2);
      expect(pending.map((entry) => entry.event.name)).toEqual(['ORDER_PLACED', 'ORDER_CANCELLED']);
      const [first, second] = pending;
      if (first === undefined || second === undefined) throw new Error('expected two pending entries');
      expect(first.id).not.toBe(second.id);
    });
  });

  describe('readPending', () => {
    it('returns only the entries committed by runs, in append order, across units', async () => {
      const uow = new InMemoryUnitOfWork();
      const outbox = new InMemoryOutbox(uow);

      await uow.run(async () => {
        await outbox.append(integrationEvent('ORDER_PLACED'));
      });
      await uow
        .run(async () => {
          await outbox.append(integrationEvent('ORDER_CANCELLED'));
          throw new Error('rolled back');
        })
        .catch(() => undefined);
      await uow.run(async () => {
        await outbox.append(integrationEvent('ORDER_SHIPPED'));
      });

      const pending = await outbox.readPending();
      expect(pending.map((entry) => entry.event.name)).toEqual(['ORDER_PLACED', 'ORDER_SHIPPED']);
    });

    it('returns a snapshot: later appends and marks do not change an earlier result', async () => {
      const uow = new InMemoryUnitOfWork();
      const outbox = new InMemoryOutbox(uow);

      await uow.run(async () => {
        await outbox.append(integrationEvent('ORDER_PLACED'));
      });
      const snapshot = await outbox.readPending();
      expect(snapshot).toHaveLength(1);
      const [first] = snapshot;
      if (first === undefined) throw new Error('expected one snapshot entry');

      await uow.run(async () => {
        await outbox.append(integrationEvent('ORDER_CANCELLED'));
      });
      await outbox.markSent(first.id);

      expect(snapshot).toHaveLength(1);
      expect(await outbox.readPending()).toHaveLength(1);
    });
  });

  describe('markSent', () => {
    it('removes the entry from the pending list without touching the other entries', async () => {
      const uow = new InMemoryUnitOfWork();
      const outbox = new InMemoryOutbox(uow);

      await uow.run(async () => {
        await outbox.append(integrationEvent('ORDER_PLACED'));
        await outbox.append(integrationEvent('ORDER_CANCELLED'));
      });
      const pending = await outbox.readPending();
      expect(pending).toHaveLength(2);
      const [first, second] = pending;
      if (first === undefined || second === undefined) throw new Error('expected two pending entries');

      await outbox.markSent(first.id);

      const remaining = await outbox.readPending();
      expect(remaining.map((entry) => entry.id)).toEqual([second.id]);
    });

    it('is a no-op for an unknown id', async () => {
      const uow = new InMemoryUnitOfWork();
      const outbox = new InMemoryOutbox(uow);

      await uow.run(async () => {
        await outbox.append(integrationEvent('ORDER_PLACED'));
      });

      await expect(outbox.markSent('does-not-exist')).resolves.toBeUndefined();
      expect(await outbox.readPending()).toHaveLength(1);
    });
  });

  describe('discard', () => {
    it('removes the entry entirely, so the relay does not reprocess it', async () => {
      const uow = new InMemoryUnitOfWork();
      const outbox = new InMemoryOutbox(uow);

      await uow.run(async () => {
        await outbox.append(integrationEvent('ORDER_PLACED'));
        await outbox.append(integrationEvent('ORDER_CANCELLED'));
      });
      const pending = await outbox.readPending();
      expect(pending).toHaveLength(2);
      const [first, second] = pending;
      if (first === undefined || second === undefined) throw new Error('expected two pending entries');

      await outbox.discard(first.id);

      const remaining = await outbox.readPending();
      expect(remaining.map((entry) => entry.id)).toEqual([second.id]);
    });

    it('is a no-op for an unknown id', async () => {
      const uow = new InMemoryUnitOfWork();
      const outbox = new InMemoryOutbox(uow);

      await expect(outbox.discard('does-not-exist')).resolves.toBeUndefined();
    });
  });
});