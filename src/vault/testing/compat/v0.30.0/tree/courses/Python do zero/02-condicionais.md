---
type: lesson
id: 01KE70EHG08FGXRGG7M2HXHWPF
course: 01KE70EHG0KNYXJMJ5S1RK23FY
title: "Condicionais"
---
`if`, `elif` e `else` escolhem um caminho. O bloco é definido pela indentação.

```py
nota = 7
if nota >= 7:
    print("aprovada")
elif nota >= 5:
    print("recuperação")
else:
    print("reprovada")
```

## Atividades

```quiz
id: q-py-cond-1
question: "O que define o bloco de um `if` em Python?"
options: [Chaves, Indentação, A palavra end]
answer: 1
explanation: Python usa a indentação.
```

```quiz
id: q-py-cond-2
question: "Quantos `elif` um `if` pode ter?"
options: [Nenhum, Um, Quantos precisar]
answer: 2
explanation: Não há limite.
```
