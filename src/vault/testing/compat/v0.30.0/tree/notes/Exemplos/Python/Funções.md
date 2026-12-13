---
id: 01KE70EHG0C1NPZDEH0MRF19ZZ
created: 2026-06-23T22:00:00.000Z
---
# Funções

Uma função dá nome a um pedaço de código e o torna reutilizável.

```py
def saudacao(nome, pontuacao="!"):
    return f"Olá, {nome}{pontuacao}"

saudacao("Lia")
```

Parâmetros com valor padrão vêm depois dos obrigatórios. Funções também são valores: dá para passá-las como argumento (veja `sorted(lista, key=len)`).

Relacionado: [[Listas e dicionários]], [[Complexidade de algoritmos]].
