declare module 'react-test-renderer' {
  import * as React from 'react';

  export interface ReactTestInstance {
    readonly type: React.ElementType;
    readonly props: any;
    readonly children: Array<ReactTestInstance | string>;
    readonly parent: ReactTestInstance | null;
    findAllByType(type: any): ReactTestInstance[];
    findAllByProps(props: any): ReactTestInstance[];
    findAll(predicate: (node: ReactTestInstance) => boolean): ReactTestInstance[];
    findByType(type: any): ReactTestInstance;
    findByProps(props: any): ReactTestInstance;
  }

  export interface ReactTestRenderer {
    readonly root: ReactTestInstance;
    toJSON(): unknown;
    unmount(): void;
  }

  export function create(element: React.ReactElement): ReactTestRenderer;
  export function act(callback: () => void | Promise<void>): void;
}
