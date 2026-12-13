---
id: 01KE70EHG07P4J33E0ES6RRAW0
created: 2026-06-08T22:00:00.000Z
---
# Listas e dicionários

Listas guardam itens em ordem; dicionários ligam chaves a valores. Voltar para [[Variáveis e tipos]].

```python
notas = [7.5, 8.0, 9.5]
notas.append(10)
media = sum(notas) / len(notas)

contagem = {}
for palavra in "o rato roeu a roupa do rei de roma".split():
    contagem[palavra[0]] = contagem.get(palavra[0], 0) + 1
print(media, contagem)
```

- Buscar por índice numa lista custa `O(1)`; procurar um valor custa `O(n)`.
- Buscar por chave num dicionário custa `O(1)` em média.

## Para praticar

- [ ] Refazer o exercício de contar palavras com collections.Counter @due(2026-12-08) @priority(medium)
- [ ] Ler sobre list comprehension @due(2026-12-10)
- [x] Entender a diferença entre lista e tupla
