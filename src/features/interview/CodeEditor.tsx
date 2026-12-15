import CodeEditor, { type CodeEditorProps } from '@/ui/CodeEditor'

// The challenge's code editor: the app's CodeMirror editor, in this module so that the challenge
// loads it on demand (import() of this file) and the first questions never wait for it.

export default function ChallengeCodeEditor(props: CodeEditorProps) {
  return <CodeEditor {...props} className="iv-editor" />
}
