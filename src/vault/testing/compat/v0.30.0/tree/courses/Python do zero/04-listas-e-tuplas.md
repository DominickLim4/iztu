---
type: lesson
id: 01KE70EHG02BBBPV0WS6Y37N51
course: 01KE70EHG0KNYXJMJ5S1RK23FY
title: "Listas e tuplas"
---
Listas mudam; tuplas não. Use tuplas para registros que não devem ser alterados.

```py
xs = [3, 1, 2]
xs.sort()
ponto = (2, 5)
print(xs, ponto)
```

## Atividades

```quiz
id: q-py-listas-1
question: Qual destas é imutável?
options: [list, tuple, dict]
answer: 1
explanation: Tuplas não podem ser alteradas.
```

```card
id: c-py-aula-listas
front: Como acrescentar um item ao fim de uma lista?
back: "`lista.append(item)`"
```
