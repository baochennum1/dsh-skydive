// Compile the tiny test window with the .NET Framework already in Windows.
// The only CLI used is the one shipped with the user's DSH Desktop.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawn, execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

if (process.platform !== 'win32') throw new Error('This live demo requires Windows and DSH Desktop')
const dir = dirname(fileURLToPath(import.meta.url))
const root = resolve(dir, '../..')
const check = process.argv.includes('--check')
const program = process.argv.includes('--program')
const pairs = check ? Number(process.env.FLOW_PAIRS ?? '1') : 0
if (check && (!Number.isInteger(pairs) || pairs < 1 || pairs > 5)) throw new Error('FLOW_PAIRS must be 1..5')
function installDir() {
  if (process.env.DSH_DESKTOP_DIR) return resolve(process.env.DSH_DESKTOP_DIR)
  for (const hive of ['HKCU', 'HKLM']) {
    try {
      const uninstall = hive + '\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall'
      const reg = join(process.env.SystemRoot, 'System32', 'reg.exe')
      const output = execFileSync(reg, ['query', uninstall, '/s', '/v', 'InstallLocation'],
        { windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      for (const [, path] of output.matchAll(/InstallLocation\s+REG_SZ\s+([^\r\n]+)/g)) {
        if (existsSync(join(path.trim(), 'DeepSeek Harness.exe'))) return path.trim()
      }
    } catch { /* Try the other installation scope. */ }
  }
  throw new Error('Set DSH_DESKTOP_DIR to the directory containing DeepSeek Harness.exe')
}

const desktop = installDir()
const exe = join(desktop, 'DeepSeek Harness.exe')
const entry = join(desktop, 'resources', 'app.asar', 'dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js')
const temp = tmpdir()
const work = mkdtempSync(join(temp, 'skydive-bench.'))
const app = join(work, 'SkyDiveDemo.exe')
const patch = join(work, 'demo.yml')
const home = join(work, 'home')
const fw = join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319')
let ui, host
const done = child => new Promise((resolve, reject) => {
  child.once('error', reject)
  child.once('exit', code => resolve(code ?? 1))
})
try {
  execFileSync(join(fw, 'csc.exe'), ['/nologo', '/target:winexe', '/codepage:65001', '/out:' + app,
    ...['PresentationFramework', 'WindowsBase', 'PresentationCore'].map(lib => '/reference:' + join(fw, 'WPF', lib + '.dll')),
    '/reference:' + join(fw, 'System.Xaml.dll'), '/resource:' + join(dir, 'Fixture.xaml') + ',Fixture.xaml',
    join(dir, 'Fixture.cs')], { windowsHide: true, stdio: 'inherit' })
  const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1', DSH_HOME: home }
  const args = ['--expose-internals', entry]
  const version = execFileSync(exe, [...args, '--version'], { windowsHide: true, env, encoding: 'utf8' }).trim()
  console.log('DSH Desktop', version, program ? 'cua_run_code' : 'cua')
  const plugin = process.env.FLOW_PACKAGE_DIR ? resolve(process.env.FLOW_PACKAGE_DIR) : root
  const local = path => JSON.stringify(path.replaceAll('\\', '/'))
  writeFileSync(patch, [
    '- id: headless-runner', '  disabled: true', '- insert:',
    '    - id: computer-use', "      name: '@deepseek-ai/dsh-computer-use'",
    '    - id: cua-windows', "      name: '@deepseek-ai/dsh-cua-windows'",
    '      config: { agentPreset: ' + (program ? 'ptc' : 'false') + ', requireSystemInputApproval: true }',
    '    - id: cua-flow', '      name: ' + local(join(plugin, 'src/plugin.js')),
    '      config: { planner: { provider: skydive-fixture, model: offline } }',
    '    - id: windows-bench', '      name: ' + local(join(dir, 'host.js')),
  ].join('\n'))
  ui = spawn(app, [], { cwd: work, stdio: 'ignore', env: { ...process.env, FLOW_PAIRS: String(pairs) } })
  const closed = done(ui)
  for (let count = 0; !existsSync(join(work, 'start-1')); count++) {
    if (ui.exitCode !== null || count > 160) {
      const failure = join(work, 'window-error.txt')
      throw new Error(existsSync(failure) ? readFileSync(failure, 'utf8') : 'The WPF fixture did not open')
    }
    await delay(100)
  }
  host = spawn(exe, [...args, 'headless', '--patch', patch, 'Local SkyDive fixture'], {
    env: { ...env, FLOW_PAIRS: String(pairs), FLOW_PROGRAM: program ? '1' : '0' },
    cwd: work, windowsHide: true, stdio: ['ignore', 'inherit', 'inherit'],
  })
  const finished = done(host)
  const timeout = setTimeout(() => { console.error('Demo timeout'); host.kill() }, 60000 + 30000 * pairs)
  timeout.unref()
  const ready = setInterval(() => {
    if (check) return
    if (!existsSync(join(work, 'result-1'))) return
    clearTimeout(timeout)
    clearInterval(ready)
  }, 250)
  ready.unref()
  const winner = await Promise.race([finished.then(code => ({ code })), closed.then(uiCode => ({ uiCode }))])
  clearInterval(ready)
  clearTimeout(timeout)
  if (winner.uiCode !== undefined) {
    writeFileSync(join(work, 'stop'), '')
    const code = await Promise.race([finished, delay(2500, null, { ref: false })])
    if (code === null) host.kill()
    if (check || winner.uiCode !== 0) throw new Error('Fixture closed during test')
  } else {
    process.exitCode = winner.code
    if (winner.code !== 0 && !check) await Promise.race([closed, delay(5000, null, { ref: false })])
    writeFileSync(join(work, 'close'), '')
    await Promise.race([closed, delay(2500, null, { ref: false })])
  }
} finally {
  for (const child of [host, ui]) if (child?.exitCode === null && !child.killed) child.kill()
  // mkdtempSync creates a unique directory, never remove the user's DSH_HOME.
  if (dirname(work) === temp && work.startsWith(join(temp, 'skydive-bench.'))) {
    try { rmSync(work, { recursive: true, force: true, maxRetries: 6, retryDelay: 200 }) }
    catch (error) { console.warn('Close the demo and remove its temporary folder:', work, error.code) }
  }
}
