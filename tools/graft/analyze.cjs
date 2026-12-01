const fs = require('fs'); const path = require('path')
const M = process.argv[2]; const req = (m) => require(path.join(M, 'node_modules', m))
const parser = req('@babel/parser'); const traverse = req('@babel/traverse').default
const src = fs.readFileSync(process.argv[3], 'utf8')
const ast = parser.parse(src, { sourceType: 'module', errorRecovery: true, plugins: ['jsx'] })
const body = ast.program.body
const decls = [] // {i, names, start, end, refs}
const byName = new Map()
body.forEach((st, i) => {
  const names = []
  if (st.type === 'FunctionDeclaration' || st.type === 'ClassDeclaration') names.push(st.id.name)
  else if (st.type === 'VariableDeclaration') st.declarations.forEach((d) => { const walk = (p) => { if (!p) return; if (p.type === 'Identifier') names.push(p.name); else if (p.type === 'ObjectPattern') p.properties.forEach((q) => walk(q.value || q.argument)); else if (p.type === 'ArrayPattern') p.elements.forEach(walk); else if (p.type === 'AssignmentPattern') walk(p.left); else if (p.type === 'RestElement') walk(p.argument) }; walk(d.id) })
  const d = { i, names, start: st.start, end: st.end, line: st.loc.start.line, lines: st.loc.end.line - st.loc.start.line + 1, type: st.type, refs: new Set() }
  decls.push(d); names.forEach((n) => byName.set(n, d))
})
traverse(ast, { Identifier(p) { if (!p.isReferencedIdentifier() && !(p.parentPath.isAssignmentExpression() && p.key === 'left')) return; const b = p.scope.getBinding(p.node.name); if (!b || b.scope.block !== ast.program) return; let top = p; while (top.parentPath && top.parentPath.node !== ast.program) top = top.parentPath; const d = decls[top.key]; if (d && !d.names.includes(p.node.name)) d.refs.add(p.node.name) }, JSXIdentifier() {} })
fs.writeFileSync(process.argv[4], JSON.stringify(decls.map((d) => ({ ...d, refs: [...d.refs] }))))
console.log('decls', decls.length)
