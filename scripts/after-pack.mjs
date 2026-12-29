import fs from 'node:fs';
import path from 'node:path';

// 激进瘦身：删除本应用不用的运行时组件。
// - dxcompiler/dxil：WebGPU 着色器编译组件，MarkView 不用 WebGPU。
// - libGLESv2/libEGL/d3dcompiler_47/vk_swiftshader/vulkan：GPU 与软渲染回退栈。移除后 Chromium 退回 CPU 软件渲染，
//   页面渲染、KaTeX/Mermaid、PDF 打印与长图分段截图均已实测正常，EyeDropper 仍可用；代价是 WebGL 不可用、无硬件加速，
//   大文档/高分屏滚动更吃 CPU。若需恢复硬件加速，把这几项从 PRUNE 移除即可。
// 注意：ffmpeg.dll 是 Electron 43 启动硬依赖（实测删除后主进程挂起），不可裁剪；LICENSES.chromium.html 属许可文件，保留。
const PRUNE = [
  'dxcompiler.dll',
  'dxil.dll',
  'libGLESv2.dll',
  'libEGL.dll',
  'd3dcompiler_47.dll',
  'vk_swiftshader.dll',
  'vk_swiftshader_icd.json',
  'vulkan-1.dll',
];

export default async function afterPack(context) {
  if (context.packager.platform.nodeName !== 'win32') return;
  for (const name of PRUNE) fs.rmSync(path.join(context.appOutDir, name), { force: true });
  // 仅当 app.asar 缺失时 Electron 才会加载 default_app.asar，本应用用不到（prep-runtime 已跳过复制，这里兜底清理）。
  try { fs.rmSync(path.join(context.appOutDir, 'resources', 'default_app.asar'), { force: true }); } catch {}
}
