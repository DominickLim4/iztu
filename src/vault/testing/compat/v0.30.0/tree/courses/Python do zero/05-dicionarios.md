---
type: lesson
id: 01KE70EHG0ZR825H6TPVYE481V
course: 01KE70EHG0KNYXJMJ5S1RK23FY
title: "Dicionários"
---
Um dicionário liga chaves a valores, com busca rápida por chave.

```py
idades = {"Ana": 20, "Bia": 22}
idades["Caio"] = 19
print(idades.get("Davi", "não sei"))
```

## Atividades

```quiz
id: q-py-dict-1
question: "O que `d.get(\"x\", 0)` devolve se não houver \"x\"?"
options: [Um erro, None, "0"]
answer: 2
explanation: O segundo argumento é o valor padrão.
```
