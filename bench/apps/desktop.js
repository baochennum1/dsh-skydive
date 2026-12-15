import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const libre = '/Applications/LibreOffice.app/Contents/MacOS/soffice'

export async function launch(folder, task, data) {
  const profile = join(folder, 'profile')
  mkdirSync(profile, { recursive: true })
  const office = task === 'writer'
  let child
  if (office) {
    const user = join(profile, 'user')
    mkdirSync(user)
    writeFileSync(join(user, 'registrymodifications.xcu'), `<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry">
<item oor:path="/org.openoffice.Office.Common/Misc"><prop oor:name="ShowTipOfTheDay" oor:op="fuse"><value>false</value></prop></item>
<item oor:path="/org.openoffice.Office.Common/Misc"><prop oor:name="FirstRun" oor:op="fuse"><value>false</value></prop></item>
</oor:items>`)
    const doc = join(folder, 'Quarterly.odt')
    writeFileSync(join(folder, 'Quarterly.txt'), data.original.join('\n') + '\n')
    const flags = ['-env:UserInstallation=' + pathToFileURL(profile).href, '--nologo', '--nofirststartwizard', '--norestore']
    const convert = spawn(libre, [...flags, '--headless', '--convert-to', 'odt', '--outdir', folder, join(folder, 'Quarterly.txt')], { stdio: 'ignore' })
    await new Promise((resolve, reject) => { convert.on('exit', resolve); convert.on('error', reject) })
    child = spawn(libre, [...flags, doc], { stdio: 'ignore' })
  } else {
    const initial = join(profile, 'Default')
    mkdirSync(initial)
    const roots = {}
    for (const [i, key] of ['bookmark_bar', 'other', 'synced'].entries()) {
      roots[key] = { type: 'folder', id: String(i + 1), name: key, children: [] }
    }
    roots.bookmark_bar.children.push({ type: 'url', id: '4', name: 'Project notes', url: 'https://example.invalid/notes' })
    writeFileSync(join(initial, 'Bookmarks'), JSON.stringify({ version: 1, roots }))
    child = spawn(chrome, ['--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check',
      '--disable-background-networking', '--disable-sync', '--disable-extensions', '--force-renderer-accessibility',
      '--window-size=1150,830','about:blank'], { stdio: 'ignore' })
  }
  if (!child.pid) throw new Error('Failed to start test application')
  const close = async () => {
    if (child.exitCode === null && !child.signalCode) {
      child.kill('SIGTERM')
      for (let i = 0; i < 30 && child.exitCode === null && !child.signalCode; i++) await delay(100)
      if (child.exitCode === null && !child.signalCode) child.kill('SIGKILL')
    }
  }
  await delay(3300)
  if (child.exitCode !== null || child.signalCode) throw new Error('Isolated process ended')
  return { folder, profile, selector: String(child.pid), name: office ? 'LibreOffice' : 'Google Chrome', close }
}
