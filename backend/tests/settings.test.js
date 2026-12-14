const request = require('./helpers/csrfRequest');
const { setupAuthBypass, restoreStatefulMocks } = require('./helpers/authBypass');

jest.mock('../src/prismaClient', () => require('./__mocks__/src/prismaClient'));
const prisma = require('../src/prismaClient');
const app = require('../server');

describe('Settings endpoints', () => {
  const agent = request.agent(app);
  beforeEach(() => {
    prisma.state.mockSettings = {};
    jest.resetAllMocks();
    restoreStatefulMocks(prisma);
    setupAuthBypass(prisma);
  });

  test('GET /api/settings returns object', async () => {
    prisma.state.mockSettings['currency'] = '$';
    const res = await agent.get('/api/settings');
    expect(res.status).toBe(200);
    expect(res.body.currency).toBe('$');
  });

  test('GET /api/settings exposes opening hours, venue contact details, and message of the day to public callers', async () => {
    const hours = JSON.stringify([{ isOpen: true, opensAt: '09:00', closesAt: '17:00' }]);
    const message = 'Welcome to the club';
    prisma.state.mockSettings['venue_opening_hours'] = hours;
    prisma.state.mockSettings['venue_motd'] = message;
    prisma.state.mockSettings['venue_address'] = '1 Main Street, Brussels';
    prisma.state.mockSettings['venue_phone'] = '+32 2 123 45 67';

    const res = await agent.get('/api/settings');
    expect(res.status).toBe(200);
    expect(res.body.venue_opening_hours).toBe(hours);
    expect(res.body.venue_motd).toBe(message);
    expect(res.body.venue_address).toBe('1 Main Street, Brussels');
    expect(res.body.venue_phone).toBe('+32 2 123 45 67');
  });

  test('GET /api/settings exposes the table animation toggle to the public status board', async () => {
    prisma.state.mockSettings['table_animations'] = 'true';

    const res = await agent.get('/api/settings');
    expect(res.status).toBe(200);
    expect(res.body.table_animations).toBe('true');
  });

  test('GET /api/settings never exposes secrets to unauthenticated callers', async () => {
    prisma.state.mockSettings['currency'] = '€';
    prisma.state.mockSettings['app_name'] = 'Hall';
    prisma.state.mockSettings['local_admin_password_hash'] = '$2a$10$secret';
    prisma.state.mockSettings['oidc_client_secret'] = 'super-secret';
    prisma.state.mockSettings['smtp_pass'] = 'smtp-secret';

    const res = await agent.get('/api/settings');
    expect(res.status).toBe(200);
    expect(res.body.currency).toBe('€');
    expect(res.body.app_name).toBe('Hall');
    expect(res.body.local_admin_password_hash).toBeUndefined();
    expect(res.body.oidc_client_secret).toBeUndefined();
    expect(res.body.smtp_pass).toBeUndefined();
    expect(res.body.smtp_pass_set).toBeUndefined();
  });

  test('PATCH /api/settings allowed when no auth configured', async () => {
    const res = await agent.patch('/api/settings').send({ currency: '€' });
    expect(res.status).toBe(200);
    expect(res.body.currency).toBe('€');
  });
});
