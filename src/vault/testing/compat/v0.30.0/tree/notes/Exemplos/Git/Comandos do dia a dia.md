---
id: 01KE70EHG074MFHDP70MHAJAS2
created: 2026-09-01T22:00:00.000Z
---
# Comandos do dia a dia

![[Fluxo do Git.excalidraw]]

```bash
git status
git switch -c minha-feature
git add -p
git commit -m "feat: adiciona busca"
git push -u origin minha-feature
```

| Quero… | Comando |
| --- | --- |
| desfazer mudanças num arquivo | `git restore arquivo` |
| tirar do stage | `git restore --staged arquivo` |
| ver o histórico resumido | `git log --oneline --graph` |
| trazer o remoto sem juntar | `git fetch` |

- [ ] Praticar git rebase -i num repositório de teste @due(2026-12-12) @priority(medium)
- [ ] Configurar chave SSH no GitHub @due(2026-12-09) @priority(high)
