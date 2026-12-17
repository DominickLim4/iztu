import CodeEditor, { type CodeEditorProps } from '@/ui/CodeEditor'

// The plugin editor's code editor: the app's CodeMirror editor, in this module so that only the
// editor screen loads it (import() of this file), never the list or a panel.

export default function PluginCodeEditor(props: CodeEditorProps) {
  return <CodeEditor {...props} className="plg-code-editor" />
}
