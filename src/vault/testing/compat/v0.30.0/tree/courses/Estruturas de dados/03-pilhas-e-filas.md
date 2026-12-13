---
type: lesson
id: 01KE70EHG0FKZE5WJ7BD4KM4SW
course: 01KE70EHG0162NNDT0RZ7SCV31
title: "Pilhas e filas"
---
Pilha: último a entrar, primeiro a sair. Fila: primeiro a entrar, primeiro a sair.

## Atividades

```quiz
id: q-ed-pilha-1
question: Qual estrutura a BFS usa?
options: [Pilha, Fila, Heap]
answer: 1
explanation: A fila mantém a ordem por camadas.
```

```exercise
id: e-ed-pilha-1
prompt: "Inverta a lista usando uma pilha (sem `reverse`)."
lang: js
entry: inverter
starter: "function inverter(xs) {\n  return xs\n}\n"
cases: [{ args: [[1,2,3]], expected: [3,2,1] }, { args: [[]], expected: [] }]
```
