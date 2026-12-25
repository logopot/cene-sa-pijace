import { Note } from './TermNote.styled.js'

// One sentence under a heading that explains a term the page uses (for example
// "Tovljenici su svinje u tovu, namenjene klanju."). The text comes from the caller.
function TermNote({ children }) {
  return <Note>{children}</Note>
}

export default TermNote
