---
type: lesson
id: 01KE70EHG0M4HFWE030Z0FDCYV
course: 01KE70EHG0KNYXJMJ5S1RK23FY
title: "Funções"
---
Funções recebem parâmetros e devolvem valores com `return`.

```py
def dobro(x):
    return 2 * x

dobro(21)
```

## Atividades

```exercise
id: e-py-func-1
prompt: "Escreva `maior(xs)` que devolve o maior número da lista, sem usar `max`."
lang: py
entry: maior
starter: "def maior(xs):\n    pass\n"
cases: [{ args: [[3,9,2]], expected: 9 }, { args: [[-5,-2]], expected: -2 }]
```
