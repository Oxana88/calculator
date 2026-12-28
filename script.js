'use strict'

// Evaluate only calculator syntax. A decimal point immediately before a
// parenthesis denotes multiplication, while 47.5 remains a single number.
function evaluate(expression) {
  const text = expression.replace(/\s/g, '').replace(/,/g, '.')
    .replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/−/g, '-')
    .replace(/([\d)π])\.(?=\()/g, '$1*')
  let pos = 0
  function take(token) {
    if (text[pos] !== token) return false
    pos++
    return true
  }
  function factor() {
    if (take('-')) return -factor()
    if (take('+')) return factor()
    if (take('π')) return Math.PI
    const root = take('√')
    if (take('(')) {
      const value = sum()
      if (!take(')') && !(root && pos === text.length)) throw SyntaxError()
      return root ? Math.sqrt(value) : value
    }
    if (root) return Math.sqrt(factor())
    const number = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(text.slice(pos))
    if (!number) throw SyntaxError()
    pos += number[0].length
    const value = Number(number[0])
    if (!Number.isFinite(value)) throw RangeError()
    return value
  }
  function product() {
    let value = factor()
    while (pos < text.length) {
      if (take('*')) value *= factor()
      else if (take('/')) value /= factor()
      else if (/[π√(]/.test(text[pos]) || (/[)π]/.test(text[pos-1]) && /\d/.test(text[pos]))) {
        value *= factor()
      } else break
      if (!Number.isFinite(value)) throw RangeError()
    }
    return value
  }
  function sum() {
    let value = product()
    while (pos < text.length) {
      if (take('+')) value += product()
      else if (take('-')) value -= product()
      else break
    }
    if (!Number.isFinite(value)) throw RangeError()
    return value
  }
  const value = sum()
  if (pos !== text.length) throw SyntaxError()
  return value
}

const byId = id => document.getElementById(id)
const main = byId('input1')
const rate = byId('inputpercent')
const base = byId('inputpercentfrom')
const historyBox = byId('ex')
const screens = new Map()
let active = main
let percentage = false
let previous = null

function analyzeRoots(text) {
  const stack = [], bars = []
  let depth = 0, maxDepth = 0
  function finish(end) {
    const item = stack.pop()
    if (item?.root) {
      depth--
      bars.push({...item,end})
    }
  }
  for (let n=0; n<text.length; n++) {
    if (text[n] === '(') {
      const root = text[n-1] === '√'
      if (root) maxDepth = Math.max(maxDepth, ++depth)
      stack.push({root,start:n,depth})
    } else if (text[n] === ')') finish(n+1)
  }
  // A pasted radical can precede a single number without parentheses.
  for (const match of text.matchAll(/√([+−-]?(?:π|(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?))/gi)) {
    const start = match.index + 1
    const level = 1 + bars.filter(b => b.start < start && b.end > start).length +
      stack.filter(b => b.root && b.start < start).length
    bars.push({start,end:start+match[1].length,depth:level})
    maxDepth = Math.max(maxDepth,level)
  }
  const count = stack.length
  while (stack.length) finish(text.length + count - stack.length + 1)
  return {bars,count,maxDepth}
}

function renderSymbols(layer,text,bars) {
  const symbols = new Set(bars.map(bar=>bar.start-1))
  const fragment = document.createDocumentFragment()
  let last = 0
  for (let n=0; n<text.length; n++) {
    if (!symbols.has(n)) continue
    fragment.append(text.slice(last,n))
    const placeholder = document.createElement('span')
    placeholder.className = 'root-slot'
    placeholder.textContent = '√'
    fragment.append(placeholder)
    last = n+1
  }
  fragment.append(text.slice(last))
  layer.append(fragment)
}

function drawRoots(layer,bars,maxDepth,step) {
  // One continuous SVG stroke forms both the hook and the overbar.
  const range = document.createRange()
  const offsets = new Map([[0,0]])
  let cursor = 0
  const ends = new Set(bars.map(bar=>bar.end))
  for (const node of layer.childNodes) {
    const run = node.firstChild || node
    for (const end of ends) {
      if (end <= cursor || end > cursor+run.length) continue
      range.setStart(run,0)
      range.setEnd(run,end-cursor)
      offsets.set(end,range.getBoundingClientRect().right-layer.getBoundingClientRect().left)
    }
    cursor += run.length
  }
  const slots = [...layer.querySelectorAll('.root-slot')]
  const svgNS = 'http://www.w3.org/2000/svg'
  const origin = layer.getBoundingClientRect().left
  bars.sort((a,b)=>a.start-b.start).forEach((bar,index)=>{
    const slot = slots[index].getBoundingClientRect()
    const left = slot.left-origin
    const w = slot.width - (parseFloat(getComputedStyle(slots[index]).letterSpacing) || 0)
    const top = -9-(maxDepth-bar.depth)*step
    const svg = document.createElementNS(svgNS,'svg')
    svg.setAttribute('class','root-line')
    const path = document.createElementNS(svgNS,'path')
    path.setAttribute('d',`M ${left+.5} -1 l ${w*.2} -1 L ${left+w*.53} 5 L ${left+w-.6} ${top} H ${offsets.get(bar.end)}`)
    svg.setAttribute('aria-hidden','true')
    svg.append(path)
    layer.append(svg)
  })
}

// Completed expressions have real closing parentheses, never blinking hints.
function historyExpression(value) {
  const text = value.replace(/\s/g,'')
  return text + ')'.repeat(analyzeRoots(text).count)
}

function appendHistory(label,result) {
  const row = document.createElement('div')
  row.className = 'history-row'
  const formula = document.createElement('span')
  formula.className = 'history-formula'
  const {bars,maxDepth} = analyzeRoots(label)
  if (maxDepth) row.style.paddingTop = (4*maxDepth)+'px'
  renderSymbols(formula,label,bars)
  row.append(formula,' = '+result)
  historyBox.append(row)
  drawRoots(formula,bars,maxDepth,4)
  row.scrollLeft = row.scrollWidth
}

// The input retains the native caret, selection and mobile keyboard.
// Decorations use character offsets in the same fixed-width font.
function decorate(field) {
  const {layer} = screens.get(field)
  const text = field.value
  const {bars,count,maxDepth} = analyzeRoots(text)
  layer.replaceChildren()
  const {box} = screens.get(field)
  box.classList.toggle('formatted',Boolean(count || bars.length))
  if (!count && !bars.length) {
    field.style.paddingTop = field.style.paddingRight = ''
    field.removeAttribute('aria-description')
    return
  }
  const step = Math.min(4,14/Math.max(1,maxDepth))
  const lift = maxDepth*step/2
  field.style.paddingTop = 2*lift+'px'

  // Render the visible text and the pending parentheses in one inline flow.
  renderSymbols(layer,text,bars)
  const full = layer.getBoundingClientRect().width
  if (count) {
    const hint = document.createElement('span')
    hint.className = 'closing-hint'
    hint.textContent = ')'.repeat(count)
    layer.append(hint)
  }
  const width = field.getBoundingClientRect().width
  const spare = Math.min(layer.getBoundingClientRect().width-full,width/3)
  field.style.paddingRight = spare+'px'
  layer.style.left = (Math.max(0,(width-full-spare)/2)-field.scrollLeft)+'px'
  layer.style.top = (field.getBoundingClientRect().height/2+lift)+'px'

  drawRoots(layer,bars,maxDepth,step)
  field.setAttribute('aria-description', count ? 'Осталось закрыть скобок: '+count : '')
}
for (const [field,label] of [[main,'Выражение'],[rate,'Процент'],[base,'Выражение для расчёта процента']]) {
  const box = document.createElement('div')
  box.className = 'display'



  const layer = document.createElement('span')
  layer.className = 'math-layer'
  layer.setAttribute('aria-hidden','true')
  field.replaceWith(box)
  box.append(field,layer)
  screens.set(field,{box,layer})
  field.setAttribute('aria-label',label)
  field.autocomplete = 'off'
  field.spellcheck = false
  field.maxLength = 512
  field.removeAttribute('onpaste')
  field.addEventListener('focus',()=>{active=field})
  field.addEventListener('scroll',()=>decorate(field))
  field.addEventListener('input',()=>{
    previous = null
    clearError()
    decorate(field)
  })
  new ResizeObserver(()=>decorate(field)).observe(box)
}

const error = document.createElement('div')
error.className = 'calc-error'
error.setAttribute('role','alert')
byId('percentin').after(error)

function clearError() {
  error.textContent = ''
}

function cancelLink() {
  historyBox.replaceChildren()
}

function setField(field,text,caret=text.length) {
  field.value = text
  field.setSelectionRange(caret,caret)
  decorate(field)
  if (caret === text.length && field.scrollWidth > field.clientWidth) {
    field.scrollLeft = field.scrollWidth
    decorate(field)
  }
}

function clearFields() {
  percentage = false
  previous = null
  active = main
  screens.get(main).box.hidden = false
  byId('percentin').style.display = 'none'
  clearError()
  for (const field of screens.keys()) setField(field,'')
}

function startPercent(shortcut=false) {
  clearError()
  if (!percentage) {
    const value = previous ?? main.value
    previous = null
    percentage = true
    screens.get(main).box.hidden = true
    byId('percentin').style.display = 'flex'
    setField(shortcut ? rate : base,value)
  }
  const target = shortcut ? base : rate
  target.focus()
}

function getResult() {
  clearError()
  const label = percentage ? historyExpression(rate.value)+' % от '+historyExpression(base.value) : historyExpression(main.value)
  try {
    const value = percentage
      ? evaluate(rate.value)*evaluate(base.value)/100
      : evaluate(previous ?? main.value)
    if (!Number.isFinite(value)) throw RangeError()
    const digits = Number(byId('inputRound').value)
    const result = value.toLocaleString('en-US',{
      useGrouping:false, minimumFractionDigits:digits, maximumFractionDigits:digits
    }).replace(/^-0(\.0+)?$/, '0$1')
    appendHistory(label,result)
    clearFields()
    setField(main,result)
    previous = String(value)
  } catch (e) {
    error.textContent = e instanceof RangeError
      ? 'Проверьте деление на ноль, область корня и величину числа.'
      : 'Проверьте числа, знаки операций и скобки.'
  }
}

function enter(key) {
  if (key === 'C') return clearFields()
  if (key === '%') return startPercent()
  if (key === '=') return getResult()
  clearError()
  const field = active
  let line = field.value
  let start = field.selectionStart, end = field.selectionEnd
  if (previous !== null && start === line.length && start === end && key !== '←') {
    line = /^[\d.,(π]$/.test(key) ? '' : previous
    start = end = line.length
  }
  previous = null
  const selected = line.slice(start,end)
  if (key === '←') {
    if (start === end) start = Math.max(0,start-(line.slice(0,start).endsWith('√(')?2:1))
    key = ''
  } else if (key === '+/-') {
    const value = selected || line
    if (!selected) { start = 0; end = line.length }
    key = !value ? '-' : /^-?[\d.,]+$/.test(value)
      ? (value.startsWith('-') ? value.slice(1) : '-'+value)
      : '-('+value+')'
  } else if (key === '√') {
    if (selected) key = '√('+selected+')'
    else if (start === line.length && line && !/[+*/(−-]$/.test(line)) {
      start = 0
      key = '√('+line+')'
    } else key = '√('
  }
  const next = line.slice(0,start)+key+line.slice(end)
  if (next.length <= field.maxLength) setField(field,next,start+key.length)
}

for (const button of document.querySelectorAll('.wrapper button')) {
  button.onclick = () => enter(button.textContent.trim())
}

document.addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
  if (event.target === byId('inputRound') && event.key !== 'Enter') return
  if (event.key === 'Enter' && event.target.matches('a')) return
  if (event.key === '%' && !percentage && main.value) {
    event.preventDefault()
    startPercent(true)
    return
  }
  const shortcuts = { Enter:'=', Backspace:'←', Escape:'C', c:'C', ',':'.' }
  const key = shortcuts[event.key] ?? event.key
  if (!/^[0-9+*/().%=C←π√-]$/.test(key)) return
  event.preventDefault()
  enter(key)
})
