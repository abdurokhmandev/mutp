// API sozlamalari — frontend va backend ulanishi
(function () {
  const host = window.location.hostname;

  // Local development: sahifalarni Django o'zi beradi
  if (host === 'localhost' || host === '127.0.0.1') {
    window.APP_CONFIG = { API_BASE_URL: '/api/v1' };
    return;
  }

  // Production (Railway API)
  window.APP_CONFIG = {
    API_BASE_URL: 'https://mutp-production.up.railway.app/api/v1',
  };
})();
