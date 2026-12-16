export { NoteReader, type NoteReaderProps } from './reader/NoteReader'
export {
  annotationHandle,
  type ReaderAnnotationEvent,
  type ReaderAnnotations,
  type ReaderHandle,
  type ReaderRun,
  type ReaderSelection,
} from './reader/annotations'
export {
  NoteWriter,
  type NoteWriterProps,
  type WriterAttachments,
  type WriterControls,
} from './writer/NoteWriter'
export { NotesScreen, type NotesRoute, type NotesScreenProps } from './screen/NotesScreen'
export {
  createNotesRuntime,
  type NotesRuntime,
  type NotesRuntimeOptions,
} from './workspace/runtime'
export { AttachmentRefusal } from './editor/context'
export type {
  EmbedPreview,
  EmbedPreviews,
  FencedBlockProps,
  FencedBlockRenderers,
  FencedBlockSource,
} from './editor/context'
export {
  FACE_KEYS,
  noteFacesOf,
  setNoteFace,
  type DefaultFaces,
  type FaceChange,
  type FacePart,
  type FaceSet,
} from './faces'
export type {
  NoteAccessories,
  NoteAccessoryProps,
  NoteTitles,
  NoteTools,
  NoteToolProps,
  TypedNote,
  TypedNotes,
} from './slots'
export type { NotesWorkspaceOptions, WorkspaceNotice } from './workspace/workspace'
export type { RevealTarget } from './editor/reveal-position'
// The open vault with the device's mounts shown inside it (a class's content, read-only): the notes
// runtime reads lessons and topics through it. Here so that it comes with the notes' code, in one load.
export { mountedView } from '@/session/mounted'
