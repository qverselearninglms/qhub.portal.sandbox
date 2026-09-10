import type { CSSProperties, Ref } from "react"

/**
 * The Zoom Video SDK's two custom elements.
 *
 * `attachVideo` renders a remote participant into a `<video-player>`, and that
 * element must be inside a `<video-player-container>` — the SDK checks both by
 * TAG NAME at runtime, so a plain `<video>` is refused however it is styled.
 *
 * Declared rather than imported: the SDK ships the classes as types but does
 * not register the elements from the module entry point, and React needs to
 * know the tags are legal JSX either way.
 */
declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "video-player-container": {
        style?: CSSProperties
        children?: React.ReactNode
        ref?: Ref<HTMLElement>
      }
      "video-player": {
        style?: CSSProperties
        ref?: Ref<HTMLElement>
      }
    }
  }
}
