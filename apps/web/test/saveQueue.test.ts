import { expect, test } from 'vitest';
import { ApiError } from '../src/state/api';
import { SaveQueue } from '../src/state/saveQueue';

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test('while someone types, only the last version is sent', async () => {
  const queue = new SaveQueue(5, 5);
  const sent: string[] = [];
  for (const text of ['a', 'ab', 'abc']) queue.add('job', async () => void sent.push(text));
  queue.add('customer', async () => void sent.push('customer'));
  expect(queue.getState().status).toBe('saving');
  await pause(30);
  expect(sent).toEqual(['abc', 'customer']);
  expect(queue.getState().status).toBe('saved');
  expect(queue.isIdle).toBe(true);
});

test('one save waits for the other, so that versions stay in order', async () => {
  const queue = new SaveQueue(1, 5);
  const log: string[] = [];
  queue.add('job', async () => {
    log.push('first starts');
    await pause(20);
    log.push('first ends');
  });
  await pause(8);
  queue.add('job', async () => void log.push('second'));
  await pause(50);
  expect(log).toEqual(['first starts', 'first ends', 'second']);
});

test('without the server, changes wait and are sent later', async () => {
  const queue = new SaveQueue(1, 5);
  let isUp = false;
  const sent: string[] = [];
  const send = (text: string) => async () => {
    if (!isUp) throw new ApiError(0, 'no connection');
    sent.push(text);
  };
  queue.add('job', send('old'));
  await pause(20);
  expect(queue.getState().status).toBe('offline');
  expect(queue.isIdle).toBe(false);
  queue.add('job', send('new'));
  isUp = true;
  await pause(30);
  expect(sent).toEqual(['new']);
  expect(queue.getState().status).toBe('saved');
});

test('a refusal is shown until the same thing is saved', async () => {
  const queue = new SaveQueue(1, 5);
  queue.add('job', async () => {
    throw new ApiError(409, 'Changed', 'changed');
  });
  expect(await queue.flush()).toBe(false);
  expect(queue.getState()).toEqual({ status: 'refused', message: 'Changed', code: 'changed' });
  queue.add('job', async () => undefined);
  expect(await queue.flush()).toBe(true);
  expect(queue.getState().status).toBe('saved');
});
