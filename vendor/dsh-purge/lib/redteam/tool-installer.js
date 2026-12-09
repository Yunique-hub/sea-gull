import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { TOOL_CATALOG, defaultToolkitDir, loadPlatformConfig, npcapInstalled, savePlatformConfig, resolveTool, scanFolderForTools } from './platform-config.js';

const releases = JSON.parse(fs.readFileSync(new URL('./tool-releases.json', import.meta.url), 'utf8'));
const execute = promisify(execFile);
const jobs = new Map();
const jobPath = root => path.join(root, 'toolkit-install.json');

export function toolkitDirectory(value, root) {
  const raw = typeof value === 'string' ? value.trim() : '';
  /* 留空即默认工具箱：用户不必先知道 $DSH_HOME 在哪。 */
  const selected = raw || defaultToolkitDir(root);
  if (!path.isAbsolute(selected)) throw Error('工具安装目录必须使用绝对路径');
  const dir = path.resolve(selected);
  if (dir === path.parse(dir).root) throw Error('请选择具体文件夹，不能直接使用磁盘根目录');
  if (fs.existsSync(dir) && !fs.statSync(dir).isDirectory()) throw Error('工具安装目录不能指向文件');
  return dir;
}

function pythonPath() {
  if (process.env.SEAGULL_PYTHON && fs.existsSync(process.env.SEAGULL_PYTHON)) return process.env.SEAGULL_PYTHON;
  for (const candidate of [
    path.join(path.dirname(process.execPath), 'resources/runtime/primary-runtime/dependencies/python/python.exe'),
    path.resolve(path.dirname(process.execPath), '../../python/python.exe'),
  ]) if (fs.existsSync(candidate)) return candidate;
  return process.platform === 'win32' ? 'python' : 'python3';
}

async function download(asset, target, fetcher, update, options = {}) {
  const url = new URL(asset.url);
  /* GitHub releases + Nmap 官方 dist 目录；其它地址一律拒绝。 */
  const registered = (url.hostname === 'github.com' && url.pathname.includes('/releases/download/'))
    || (url.hostname === 'nmap.org' && /^\/dist\/nmap-[\d.]+-win32\.zip$/.test(url.pathname));
  if (url.protocol !== 'https:' || !registered) throw Error('下载地址不是已登记的官方发布文件');
  if (!/^[a-f0-9]{64}$/i.test(asset.sha256)) throw Error('发布文件缺少 SHA-256');
  /* 有代理时优先走 curl：Node fetch 不读 HTTPS_PROXY，国内直连 GitHub 经常只有几十 KB/s。
     curl 同时支持 http(s) 与 socks 代理；没有 curl 就回退到 fetch。注入 fetcher 的测试不受影响。 */
  if (!options.injectedFetch) {
    const proxy = proxyUrl()
    let used
    try {
      used = await curlDownload(url, target, asset, update, proxy)
    } catch (error) {
      if (error && (error.code === 'ENOENT' || error.code === 'EACCES')) used = false
      else if (proxy) {
        /* 代理挂了（v2rayN 退掉但系统代理还开着）就直连再试一次。 */
        try { used = await curlDownload(url, target, asset, update, '') } catch (directError) {
          throw Error('下载失败（代理与直连都失败）：' + String((error && error.message) || error) + '；直连：' + String((directError && directError.message) || directError))
        }
      } else throw error
    }
    if (used !== false) return
  }
  const response = await fetcher(url.href, { signal: AbortSignal.timeout(180000) });
  if (!response.ok) throw Error('下载失败：HTTP ' + response.status);
  const hash = createHash('sha256');
  const handle = await fsp.open(target, 'wx');
  let bytes = 0;
  try {
    for await (const chunk of response.body) {
      bytes += chunk.length;
      if (bytes > Math.min(512 * 1024 ** 2, asset.size || 512 * 1024 ** 2)) throw Error('下载文件超出预期大小');
      hash.update(chunk);
      await handle.writeFile(chunk);
      update(bytes, asset.size || null);
    }
  } finally { await handle.close(); }
  if (hash.digest('hex') !== asset.sha256) throw Error('SHA-256 校验失败，未安装下载文件');
}

let proxyCache = { at: 0, value: '' };
/** Windows 用户级代理（v2rayN/Clash 等常只写 WinINET，不写进程环境）。 */
function systemProxy() {
  if (process.platform !== 'win32') return '';
  if (Date.now() - proxyCache.at < 30000) return proxyCache.value;
  let value = '';
  try {
    const key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings';
    const enabled = execFileSync('reg', ['query', key, '/v', 'ProxyEnable'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
    if (/ProxyEnable\s+REG_DWORD\s+0x1/i.test(enabled)) {
      const server = execFileSync('reg', ['query', key, '/v', 'ProxyServer'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
      const match = server.match(/ProxyServer\s+REG_SZ\s+([^\r\n]+)/i);
      if (match) {
        const raw = match[1].trim();
        const byScheme = {};
        for (const part of raw.split(';')) {
          const at = part.indexOf('=');
          if (at > 0) byScheme[part.slice(0, at).trim().toLowerCase()] = part.slice(at + 1).trim();
        }
        const host = byScheme.https || byScheme.http || raw.split(';')[0].split('=').pop();
        if (host) value = /^[a-z][a-z0-9+.-]*:\/\//i.test(host) ? host : 'http://' + host;
      }
    }
  } catch { /* 读不到就用直连 */ }
  proxyCache = { at: Date.now(), value };
  return value;
}

function proxyUrl() {
  for (const key of ['HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy', 'HTTP_PROXY', 'http_proxy']) {
    const value = String(process.env[key] || '').trim();
    if (value) return value;
  }
  return systemProxy();
}

/** 用 curl 下载到 target；返回 false 表示本机没有 curl，由调用方回退 fetch。 */
async function curlDownload(url, target, asset, update, proxy) {
  const env = Object.assign({}, process.env);
  /* 直连重试时必须清掉父进程代理变量，否则 curl 仍会走那个坏代理。 */
  for (const key of ['HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy', 'HTTP_PROXY', 'http_proxy']) delete env[key];
  if (proxy) {
    for (const key of ['HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy']) env[key] = proxy;
  }
  update(0, asset.size || null);
  try {
    await execute('curl', [
      '-L', '--fail', '--silent', '--show-error', '--max-time', '900',
      '--retry', '2', '--retry-delay', '2', '-o', target, url.href,
    ], { windowsHide: true, timeout: 910000, maxBuffer: 1024 * 1024, env });
  } catch (error) {
    await fsp.rm(target, { force: true }).catch(() => {});
    if (error && (error.code === 'ENOENT' || error.code === 'EACCES')) throw error;
    const detail = String((error && error.stderr) || (error && error.message) || error).trim();
    throw Error('下载失败：' + detail.slice(0, 300));
  }
  const stat = await fsp.stat(target);
  if (stat.size > Math.min(512 * 1024 ** 2, asset.size || 512 * 1024 ** 2)) {
    await fsp.rm(target, { force: true }).catch(() => {});
    throw Error('下载文件超出预期大小');
  }
  update(stat.size, asset.size || null);
  const hash = createHash('sha256');
  await new Promise((resolve, reject) => {
    const stream = fs.createReadStream(target);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', resolve);
  });
  if (hash.digest('hex') !== asset.sha256) {
    await fsp.rm(target, { force: true }).catch(() => {});
    throw Error('SHA-256 校验失败，未安装下载文件');
  }
}

export async function installToolkit(directory, root, options = {}) {
  const dir = toolkitDirectory(directory, root);
  await fsp.mkdir(dir, { recursive: true });
  const state = options.state || { id: randomUUID(), dir, state: 'running', tools: [], startedAt: new Date().toISOString() };
  const catalogue = options.releases || releases;
  const catalog = Array.isArray(options.catalog) && options.catalog.length ? options.catalog : TOOL_CATALOG;
  const platform = options.platform || process.platform;
  const arch = options.arch || process.arch;
  const run = options.execute || execute;
  const cfg = loadPlatformConfig(root);
  if (cfg.error) throw Error('现有工具配置损坏，已停止安装');
  const previous = scanFolderForTools(dir, { maxDepth: 6, maxFiles: 20000 });
  const tools = { ...cfg.tools, ...previous.assigned };
  const binDirs = [...new Set([dir, ...(cfg.binDirs || [])])];
  const save = () => savePlatformConfig({ toolkitDir: dir, tools, binDirs, envAdaptConfigured: true, envAdaptSkip: false }, root);
  if (fs.existsSync(path.join(root, 'config.json'))) await fsp.copyFile(path.join(root, 'config.json'), path.join(root, 'config.json.bak-' + state.id), fs.constants.COPYFILE_EXCL);
  save();
  for (const tool of catalog) {
    const row = { id: tool.id, label: tool.label, state: 'checking' };
    state.tools.push(row);
    let staging;
    try {
      const current = resolveTool(tool.id, { root, config: { ...cfg, toolkitDir: dir, tools, binDirs } });
      if (current.path) { tools[tool.id] = current.path; Object.assign(row, { state: 'existing', path: current.path, message: '保留已有工具' }); save(); continue; }
      if (tool.id === 'impacket') {
        row.state = 'installing'; row.message = '正在创建独立 Python 环境并安装 Impacket';
        const envDir = path.join(dir, 'impacket-0.13.1');
        const marker = path.join(envDir, '.seagull-managed');
        if (fs.existsSync(envDir) && !fs.existsSync(marker)) throw Error('Impacket 目录已存在，保留原目录，请选择其他安装目录');
        await fsp.mkdir(envDir, { recursive: true });
        await fsp.writeFile(marker, 'impacket==0.13.1\n');
        await run(pythonPath(), ['-m', 'venv', envDir], { windowsHide: true, timeout: 120000 });
        const python = path.join(envDir, platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
        await run(python, ['-m', 'pip', 'install', '--disable-pip-version-check', '--index-url', 'https://pypi.org/simple', 'impacket==0.13.1'], { windowsHide: true, timeout: 300000, maxBuffer: 4 * 1024 ** 2 });
        const entry = path.join(envDir, platform === 'win32' ? 'Scripts/secretsdump.py' : 'bin/secretsdump.py');
        if (!fs.existsSync(entry)) throw Error('Impacket 安装未产生预期入口');
        tools[tool.id] = entry;
        Object.assign(row, { state: 'installed', path: entry, message: '已安装到独立 Python 环境' }); save(); continue;
      }
      const release = catalogue[tool.id];
      const asset = release?.assets?.[platform + '-' + arch];
      if (!asset) {
        Object.assign(row, { state: 'manual', message: '此系统和架构没有已登记的官方发布文件；把程序放进安装目录后重新点「自动分配」' });
        continue;
      }
      const group = tool.id === 'frpc' || tool.id === 'frps' ? 'frp' : tool.id;
      const destination = path.join(dir, group + '-' + release.version.replace(/^v/, ''));
      if (fs.existsSync(destination)) {
        const found = scanFolderForTools(destination);
        if (!found.assigned[tool.id]) throw Error('目标目录已存在但未找到工具，保留目录供检查');
        Object.assign(tools, found.assigned);
        Object.assign(row, { state: 'existing', path: tools[tool.id], message: '使用已安装版本' }); save(); continue;
      }
      staging = await fsp.mkdtemp(path.join(dir, '.seagull-install-'));
      const downloaded = path.join(staging, 'download');
      row.state = 'downloading'; row.message = '下载官方 ' + release.version + '，并校验 SHA-256';
      await download(asset, downloaded, options.fetch || fetch, (bytes, total) => Object.assign(row, { bytes, total }), { injectedFetch: !!options.fetch });
      const content = path.join(staging, 'content');
      await fsp.mkdir(content);
      if (/\.(zip|tar\.gz|tgz)$/i.test(new URL(asset.url).pathname)) {
        row.state = 'extracting';
        await run(pythonPath(), [fileURLToPath(new URL('./extract-tools.py', import.meta.url)), downloaded, content], { windowsHide: true, timeout: 60000 });
      } else await fsp.copyFile(downloaded, path.join(content, tool.id + (platform === 'win32' ? '.exe' : '')));
      const found = scanFolderForTools(content, { maxDepth: 6 });
      if (!found.assigned[tool.id]) throw Error('发布文件中未找到预期工具入口');
      if (platform !== 'win32') for (const file of Object.values(found.assigned)) await fsp.chmod(file, 0o755);
      await fsp.rename(content, destination);
      for (const [id, file] of Object.entries(found.assigned)) tools[id] = path.join(destination, path.relative(content, file));
      await fsp.writeFile(path.join(destination, 'seagull-install.json'), JSON.stringify({ tool: group, version: release.version, source: asset.url, sha256: asset.sha256 }, null, 2));
      Object.assign(row, {
        state: 'installed',
        path: tools[tool.id],
        message: tool.id === 'masscan' && platform === 'win32' && !npcapInstalled()
          ? '已安装；Windows 扫描需要 Npcap/WinPcap 驱动'
          : '已安装、校验并配置',
      });
      save();
    } catch (error) { Object.assign(row, { state: 'failed', message: String(error.message || error) }); }
    finally {
      if (staging && path.dirname(staging) === dir && path.basename(staging).startsWith('.seagull-install-')) await fsp.rm(staging, { recursive: true, force: true });
    }
  }
  state.state = state.tools.every(t => t.state === 'installed' || t.state === 'existing') ? 'complete' : 'partial';
  state.finishedAt = new Date().toISOString();
  await fsp.mkdir(root, { recursive: true });
  await fsp.writeFile(jobPath(root), JSON.stringify(state, null, 2));
  return state;
}

export function toolkitInstallStatus(root) {
  if (jobs.has(root)) return jobs.get(root);
  try { const saved = JSON.parse(fs.readFileSync(jobPath(root), 'utf8')); return saved.state === 'running' ? { ...saved, state: 'interrupted' } : saved; }
  catch { return null; }
}

export function startToolkitInstall(directory, root) {
  const dir = toolkitDirectory(directory, root);
  const prior = jobs.get(root);
  if (prior?.state === 'running') return { ok: false, error: '已有工具安装任务正在运行', job: prior };
  const state = { id: randomUUID(), dir, state: 'running', tools: [], startedAt: new Date().toISOString() };
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(jobPath(root), JSON.stringify(state, null, 2));
  jobs.set(root, state);
  installToolkit(dir, root, { state }).catch(error => {
    Object.assign(state, { state: 'failed', error: String(error.message || error), finishedAt: new Date().toISOString() });
    try { fs.writeFileSync(jobPath(root), JSON.stringify(state, null, 2)); } catch { /* Keep the error available through the live status endpoint. */ }
  });
  return { ok: true, job: state };
}
