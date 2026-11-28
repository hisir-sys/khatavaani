// Dynamic Expo config. The only thing driven by the environment is the URL
// sub-path of the web build, so one codebase serves both targets:
//   Docker / local   EXPO_BASE_URL unset or "/"  -> served at /
//   GitHub Pages     EXPO_BASE_URL=/khatavaani   -> served at /khatavaani
// No secrets are read here or anywhere else in the app.
module.exports = ({ config }) => {
  const raw = (process.env.EXPO_BASE_URL || '').trim();
  const baseUrl = raw === '' || raw === '/' ? '' : '/' + raw.replace(/^\/+|\/+$/g, '');
  return {
    ...config,
    experiments: { ...(config.experiments || {}), baseUrl },
  };
};
