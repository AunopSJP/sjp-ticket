import { LiffService, LIFF_OPERATION_TIMEOUT_MS } from './liff.service';
import { environment } from '../../../environments/environment';

type LiffStub = {
  init: ReturnType<typeof vi.fn>;
  isInClient: ReturnType<typeof vi.fn>;
  isLoggedIn: ReturnType<typeof vi.fn>;
  login: ReturnType<typeof vi.fn>;
  logout: ReturnType<typeof vi.fn>;
  getProfile: ReturnType<typeof vi.fn>;
  getIDToken: ReturnType<typeof vi.fn>;
  getDecodedIDToken: ReturnType<typeof vi.fn>;
};

describe('LiffService', () => {
  let stub: LiffStub;

  beforeEach(() => {
    vi.useFakeTimers();
    environment.liffId = 'test-liff-id';
    stub = {
      init: vi.fn().mockResolvedValue(undefined),
      isInClient: vi.fn().mockReturnValue(false),
      isLoggedIn: vi.fn().mockReturnValue(false),
      login: vi.fn(),
      logout: vi.fn(),
      getProfile: vi.fn(),
    getIDToken: vi.fn().mockReturnValue(null),
    getDecodedIDToken: vi.fn().mockReturnValue(null),
    };
    vi.stubGlobal('liff', stub);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('ends initialization when the LIFF SDK promise never settles', async () => {
    stub.init.mockReturnValue(new Promise<void>(() => undefined));
    const service = new LiffService();

    const initialization = service.init({ forceLogin: false });
    await vi.advanceTimersByTimeAsync(LIFF_OPERATION_TIMEOUT_MS);
    await initialization;

    expect(service.isUnavailable()).toBe(true);
    expect(service.isReady()).toBe(false);
  });

  it('ends profile retrieval when the LIFF SDK promise never settles', async () => {
    stub.isLoggedIn.mockReturnValue(true);
    stub.getProfile.mockReturnValue(new Promise(() => undefined));
    const service = new LiffService();

    const initialization = service.init({ forceLogin: false });
    await vi.advanceTimersByTimeAsync(LIFF_OPERATION_TIMEOUT_MS);
    await initialization;

    expect(service.isReady()).toBe(true);
    expect(service.isLoggedIn()).toBe(true);
    expect(service.isUnavailable()).toBe(false);
    expect(service.profile()).toBeNull();
  });

  it('reuses the authenticated LIFF session when the next page initializes', async () => {
    stub.isLoggedIn.mockReturnValue(true);
    stub.getProfile.mockResolvedValue({ userId: 'U123', displayName: 'Reporter' });
    const service = new LiffService();

    await service.init({ forceLogin: false });
    await service.init({ forceLogin: false });

    expect(stub.init).toHaveBeenCalledTimes(1);
    expect(stub.getProfile).toHaveBeenCalledTimes(1);
    expect(service.isLoggedIn()).toBe(true);
    expect(service.profile()?.displayName).toBe('Reporter');
  });

  it('uses verified ID token claims when profile retrieval fails', async () => {
    stub.isLoggedIn.mockReturnValue(true);
    stub.getProfile.mockRejectedValue(new Error('profile unavailable'));
    const payload = btoa(JSON.stringify({ sub: 'U123', name: 'Reporter', exp: Math.floor(Date.now() / 1000) + 3600 }));
    stub.getIDToken.mockReturnValue(`header.${payload}.signature`);
    const service = new LiffService();

    await service.init({ forceLogin: false });

    expect(service.profile()).toEqual({ userId: 'U123', displayName: 'Reporter' });
  });

  it('fills the profile immediately from decoded LIFF claims without waiting for profile API', async () => {
    stub.isLoggedIn.mockReturnValue(true);
    stub.getDecodedIDToken.mockReturnValue({ sub: 'U123', name: 'Reporter', exp: Math.floor(Date.now() / 1000) + 3600 });
    const service = new LiffService();

    await service.init({ forceLogin: false });

    expect(service.profile()?.displayName).toBe('Reporter');
    expect(stub.getProfile).not.toHaveBeenCalled();
  });

  it('returns from LINE login to the app root instead of the login gate', () => {
    const service = new LiffService();

    service.login();

    expect(stub.login).toHaveBeenCalledWith({ redirectUri: `${window.location.origin}/` });
  });
});
