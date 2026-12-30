import {after, before, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {startServer} from './server-helper.js';

const valid = {roomId: 1, owner: 'Nam', title: 'Họp thử', date: '2030-05-06', startTime: '09:00', endTime: '10:00'};

describe('Booking API safety', () => {
  let server;
  before(async () => {
    server = await startServer();
  });
  after(async () => {
    await server.stop();
  });

  const post = (body) => server.api('/api/bookings', {method: 'POST', body});

  it('rejects a title made of spaces only', async () => {
    assert.equal((await post(JSON.stringify({...valid, title: '   '}))).status, 400);
  });

  it('rejects a date that does not exist', async () => {
    assert.equal((await post(JSON.stringify({...valid, date: '2030-02-31'}))).status, 400);
  });

  it('rejects a room that does not exist', async () => {
    assert.equal((await post(JSON.stringify({...valid, roomId: 9999}))).status, 400);
  });

  it('moves a booking to a free time', async () => {
    assert.equal((await post(JSON.stringify({...valid, date: '2030-05-07'}))).status, 201);
    const list = (await server.api('/api/bookings')).body;
    const target = list.find((booking) => booking.date === '2030-05-07');
    const moved = await server.api(`/api/bookings/${target.id}/reschedule`, {
      method: 'PATCH',
      body: JSON.stringify({startTime: '09:30', endTime: '10:30'}),
    });
    assert.equal(moved.status, 200);
  });

  it('refuses to move a booking onto another one', async () => {
    await post(JSON.stringify({...valid, date: '2030-05-08'}));
    await post(JSON.stringify({...valid, date: '2030-05-08', startTime: '11:00', endTime: '12:00'}));
    const list = (await server.api('/api/bookings')).body;
    const second = list.find((booking) => booking.date === '2030-05-08' && booking.startTime === '11:00');
    const moved = await server.api(`/api/bookings/${second.id}/reschedule`, {
      method: 'PATCH',
      body: JSON.stringify({startTime: '09:30', endTime: '10:30'}),
    });
    assert.equal(moved.status, 409);
  });

  const vnPattern = /[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/i;

  it('returns 400 in Vietnamese and stays alive for malformed, empty, null, or non-object POST /api/bookings bodies', async () => {
    const badBodies = ['{bad', '', '   ', 'null', '[]', '123', '"hello"', '{}'];
    for (const body of badBodies) {
      const res = await post(body);
      assert.equal(res.status, 400, `Expected 400 for body=${JSON.stringify(body)}`);
      assert.equal(typeof res.body.error, 'string');
      assert.match(res.body.error, vnPattern);

      const health = await server.api('/api/health');
      assert.equal(health.status, 200);
      assert.equal(health.body.ok, true);
    }
  });

  it('returns 400 in Vietnamese and stays alive for malformed, null, or non-object cancel bodies without cancelling', async () => {
    assert.equal((await post(JSON.stringify({...valid, date: '2030-05-09'}))).status, 201);
    const created = (await server.api('/api/bookings')).body.find((b) => b.date === '2030-05-09');
    assert.ok(created);

    for (const method of ['PATCH', 'POST']) {
      for (const body of ['{bad', 'null', '[]', '123', '"following"']) {
        const res = await server.api(`/api/bookings/${created.id}/cancel`, {method, body});
        assert.equal(res.status, 400, `Expected 400 for ${method} cancel body=${JSON.stringify(body)}`);
        assert.equal(typeof res.body.error, 'string');
        assert.match(res.body.error, vnPattern);

        const health = await server.api('/api/health');
        assert.equal(health.status, 200);
      }
    }

    const after = (await server.api('/api/bookings')).body.find((b) => b.id === created.id);
    assert.equal(after.status, 'booked');
  });

  it('returns 400 in Vietnamese and stays alive for malformed, empty, null, or non-object reschedule bodies', async () => {
    assert.equal((await post(JSON.stringify({...valid, date: '2030-05-10'}))).status, 201);
    const created = (await server.api('/api/bookings')).body.find((b) => b.date === '2030-05-10');
    assert.ok(created);

    for (const body of ['{bad', '', '   ', 'null', '[]', '123', '{}']) {
      const res = await server.api(`/api/bookings/${created.id}/reschedule`, {
        method: 'PATCH',
        body,
      });
      assert.equal(res.status, 400, `Expected 400 for reschedule body=${JSON.stringify(body)}`);
      assert.equal(typeof res.body.error, 'string');
      assert.match(res.body.error, vnPattern);

      const health = await server.api('/api/health');
      assert.equal(health.status, 200);
    }
  });
});
