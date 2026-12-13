import { useEffect, type ReactNode } from 'react'
import { getModules, registerModuleCommands } from '@/kernel'
import { DAY_CLOSE_ID } from './ids'
import { dayCloseLabels as text } from './labels'
import { openDayClose } from './opening'

// What "Fechar o dia" mounts around the shell: its command, under Início in the palette with
// "Organizar Início" as it has always been. Registered here rather than declared: a declared
// command is listed under the module's name, in the modules' block of the palette; mounted inside
// every other provider, this one registers right after the shell's own commands, where it was.

/** "Fechar o dia" from the palette, from any screen. */
export function DayCloseProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    const definition = getModules().byId(DAY_CLOSE_ID)
    if (definition === undefined) return undefined
    return registerModuleCommands(definition, [
      {
        id: `${DAY_CLOSE_ID}.open`,
        title: text.command.title,
        group: text.command.group,
        keywords: [...text.command.keywords],
        run: openDayClose,
      },
    ])
  }, [])
  return children
}
