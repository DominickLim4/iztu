---
type: lesson
id: 01KE70EHG05FMHH6JBV893YRAE
course: 01KE70EHG0KNYXJMJ5S1RK23FY
title: "Laços de repetição"
---
`for` percorre uma sequência; `while` repete enquanto a condição vale.

```py
for i in range(3):
    print(i)
```

## Atividades

```quiz
id: q-py-laco-1
question: "O que `range(3)` produz?"
options: ["1, 2, 3", "0, 1, 2", "0, 1, 2, 3"]
answer: 1
explanation: Começa em 0 e para antes do 3.
```

```exercise
id: e-py-laco-1
prompt: "Devolva a soma dos números de 1 até `n`."
lang: py
entry: soma_ate
starter: "def soma_ate(n):\n    return 0\n"
cases: [{ args: [3], expected: 6 }, { args: [10], expected: 55 }]
```
