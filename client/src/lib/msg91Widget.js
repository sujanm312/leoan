/*
  Loader and promise wrappers for MSG91's OTP Widget SDK (otp-provider.js).
  Uses exposeMethods: true so our existing custom UI fields control send/verify,
  while MSG91 delivers real SMS and returns a JWT access-token verified server-side.
*/

const SCRIPT_URLS = [
  'https://verify.msg91.com/otp-provider.js',
  'https://verify.phone91.com/otp-provider.js',
];

let scriptPromise = null;
let initializedKey = '';
let pendingSuccess = null;
let pendingFailure = null;
let widgetInstance = null;

function loadOtpScript() {
  if (typeof window.initSendOTP === 'function') return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    let i = 0;
    const attempt = () => {
      const s = document.createElement('script');
      s.src = SCRIPT_URLS[i];
      s.async = true;
      s.onload = () => {
        if (typeof window.initSendOTP === 'function') resolve();
        else { scriptPromise = null; reject(new Error('Could not initialize OTP widget')); }
      };
      s.onerror = () => {
        i += 1;
        if (i < SCRIPT_URLS.length) attempt();
        else { scriptPromise = null; reject(new Error('Could not load MSG91 OTP script')); }
      };
      document.head.appendChild(s);
    };
    attempt();
  });
  return scriptPromise;
}

async function ensureWidget({ widgetId, tokenAuth }) {
  await loadOtpScript();
  const key = `${widgetId}:${tokenAuth}`;
  if (initializedKey !== key || typeof window.sendOtp !== 'function') {
    widgetInstance = window.initSendOTP({
      widgetId,
      tokenAuth,
      exposeMethods: true,
      success: (data) => pendingSuccess?.(data),
      failure: (err) => pendingFailure?.(err),
    });
    initializedKey = key;
    const deadline = Date.now() + 4000;
    while (widgetInstance && !widgetInstance.widgetData && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 50));
    }
  }
}

const errText = (err, fallback) => {
  if (!err) return fallback;
  if (typeof err === 'string') return err;
  return err.message || err.error?.message || err.data?.message || fallback;
};

export async function widgetSendOtp(phone10, widgetCfg) {
  await ensureWidget(widgetCfg);
  return new Promise((resolve, reject) => {
    window.sendOtp(
      `91${phone10}`,
      (data) => resolve({ reqId: typeof data?.message === 'string' ? data.message : '' }),
      (err) => reject(new Error(errText(err, 'Could not send OTP SMS'))),
    );
  });
}

export async function widgetVerifyOtp(otp, reqId, widgetCfg) {
  await ensureWidget(widgetCfg);
  return new Promise((resolve, reject) => {
    let done = false;
    const finishOk = (data) => {
      if (done) return;
      done = true;
      pendingSuccess = null;
      pendingFailure = null;
      const token = data?.['access-token']
        || (typeof data?.message === 'string' && data.message.includes('.') ? data.message : '')
        || data?.data?.['access-token']
        || (typeof data === 'string' && data.includes('.') ? data : '')
        || '';
      if (!token) reject(new Error('Missing verification token from MSG91'));
      else resolve({ accessToken: token });
    };
    const finishErr = (err) => {
      if (done) return;
      done = true;
      pendingSuccess = null;
      pendingFailure = null;
      reject(new Error(errText(err, 'Invalid OTP')));
    };
    pendingSuccess = finishOk;
    pendingFailure = finishErr;
    window.verifyOtp(String(otp), finishOk, finishErr, reqId || undefined);
  });
}
