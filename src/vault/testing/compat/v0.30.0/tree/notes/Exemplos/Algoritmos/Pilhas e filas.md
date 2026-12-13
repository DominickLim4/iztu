---
id: 01KE70EHG0CQAJQDM6CG1Q5DNP
created: 2026-07-18T22:00:00.000Z
---
# Pilhas e filas

- **Pilha** (LIFO): o último a entrar é o primeiro a sair. Usada em parênteses balanceados e DFS.
- **Fila** (FIFO): o primeiro a entrar é o primeiro a sair. Usada na BFS de [[Grafos]].

```js
const pilha = []
pilha.push(1); pilha.push(2)
console.log(pilha.pop()) // 2

const fila = [1, 2]
console.log(fila.shift()) // 1 (O(n) em array; use um índice para filas grandes)
```
