export const tasks = ['form', 'prefs', 'lookup', 'route']

export function trial(task, i) {
  const title = 'Delta ' + (37 + i * 7)
  const owner = ['Ivy', 'Mina', 'Noah', 'Alex', 'Evan'][i % 5]
  const query = 'R' + (913 - i * 11)
  const reference = 'LK' + (4802 + i * 163)
  const cases = {
    form: [`把 Title 设为「${title}」，Owner 设为「${owner}」，保存草稿。`, 'Draft saved'],
    prefs: ['关闭 Email alerts，打开 Sound，保持 Compact layout 原样，应用设置。', 'Preferences applied'],
    lookup: [`在 SKU 中查询 ${query}，从新出现的两个相近结果中选择 ${query}-B。`, 'Item selected'],
    route: ['显示当前 reference，读取界面新出现的编号，把完整编号原样填入 Reference 字段，点击 Record。', 'Reference recorded'],
  }
  const [goal, until] = cases[task]
  return { task, title, owner, query, reference, goal, until }
}

export function prompt({ goal, until }, app, group) {
  const rules = group === 'builtin'
    ? '仅使用 cua_run_code。可将多步写在一个程序内。直接 var a=await cua.getApp(应用选择器), w=await a.getWindow((await a.getWindows()).find(x=>x.isOnScreen&&x.title==="Desk Tasks").windowId); inspect(await w.getAccessibilityTree())。复用 w，以最新 ID 字符串调用 await w.invoke(id) 和 await w.setValue(id,值)。'
    : '仅使用 cua_flow。直接用 {"op":"task","app":"应用选择器","mode":"background","goal":"简短完整操作目标","rounds":4,"until":"验收文字"}，仅传这六项。'
  return `请在唯一可见的 Desk Tasks 测试窗口完成本地操作。应用选择器为 ${app} 。${goal}验收文字为「${until}」。${rules}仅在这个应用后台操作，只读控件树并用控件操作，禁止其他应用、系统输入、文件、网络或外部命令。表单使用设置值。不要重复已成功的动作。读回验收文字后只回答 DONE，无法完成时只回答 BLOCKED。`
}
