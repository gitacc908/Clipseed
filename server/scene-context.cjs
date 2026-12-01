// Одинаковый контекст импортов для esbuild и запасного Webpack: код задачи, пути — как из agent-workspace.
const path = require("node:path");
const key = (file) => { const p = path.resolve(file); return process.platform === "win32" ? p.toLowerCase() : p; };
function sceneRequest(request, issuer, sceneFile, root) {
  if (!issuer || !request.startsWith(".")) return null;
  const logical = path.join(root, "agent-workspace", "Scene");
  const original = path.resolve(path.dirname(issuer), request).replace(/\.tsx$/, "");
  if (key(original) === key(logical)) return sceneFile;
  if (key(issuer) === key(sceneFile)) {
    const target = path.resolve(path.dirname(logical), request);
    return key(target.replace(/\.tsx$/, "")) === key(logical) ? sceneFile : target;
  }
  return null;
}
function sceneWebpackPlugin(sceneFile, root) {
  return { apply(compiler) {
    compiler.hooks.normalModuleFactory.tap("SceneForJob", (factory) => {
      factory.hooks.beforeResolve.tap("SceneForJob", (data) => {
        if (!data) return;
        if (data.contextInfo?.issuer && key(data.contextInfo.issuer) === key(sceneFile)) data.context = path.join(root, "agent-workspace");
        const target = sceneRequest(data.request, data.contextInfo?.issuer || "", sceneFile, root);
        if (target) data.request = target;
      });
    });
  } };
}
module.exports = { sceneRequest, sceneWebpackPlugin };
