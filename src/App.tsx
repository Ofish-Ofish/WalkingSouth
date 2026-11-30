import { useState } from 'react'
import {
  Mosaic,
  MosaicWindow,
  type MosaicNode,
} from 'react-mosaic-component'
import 'react-mosaic-component/react-mosaic-component.css'
import '@blueprintjs/core/lib/css/blueprint.css'
import '@blueprintjs/icons/lib/css/blueprint-icons.css'

function App() {
  const [tree, setTree] = useState<MosaicNode<string> | null>({
    direction: 'row',
    first: 'a',
    second: {
      direction: 'column',
      first: 'b',
      second: 'c',
    },
    splitPercentage: 50,
  })

  return (
    <div style={{ height: '100vh' }}>
      <Mosaic<string>
        className="mosaic-blueprint-theme"
        value={tree}
        onChange={setTree}
        renderTile={(id, path) => (
          <MosaicWindow<string> path={path} title={`Block ${id}`}>
            <div style={{ padding: 12 }}>content {id}</div>
          </MosaicWindow>
        )}
      />
    </div>
  )
}

export default App