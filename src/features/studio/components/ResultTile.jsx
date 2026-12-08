import { memo, useState } from 'react';
import { Check, Columns2, Download, Expand, ImageIcon, RotateCcw, Square, TriangleAlert, Upload } from 'lucide-react';
import CompareSlider from '@/components/common/CompareSlider.jsx';
import { Button } from '@/components/kit';

/**
 * The output slot, the same size as the input tiles so the page reads "inputs + inputs -> result".
 * phase: 'empty' | 'running' | 'done' | 'error'.
 */
function ResultTile({ phase, image, before, status, elapsed, missing, error, errorTitle, errorHint, onCancel, onOpen, onDownload, onUseAsInput, useAsLabel, onRetry, errorAction }) {
  const [compare, setCompare] = useState(false);
  const canCompare = phase === 'done' && !!before;

  return (
    <div className="st-slot st-result" data-phase={phase}>
      <div className="st-slot-head">
        <span className="st-step" data-done={phase === 'done' || undefined}>{phase === 'done' ? <Check aria-hidden="true" /> : '='}</span>
        <span className="st-slot-label">Result</span>
        {canCompare && (
          <button type="button" className="st-tips-btn" aria-pressed={compare} onClick={() => setCompare((c) => !c)}>
            <Columns2 aria-hidden="true" />
            Compare
          </button>
        )}
      </div>

      <div className="st-drop st-out" aria-live="polite">
        {phase === 'running' && (
          <div className="st-run" role="status">
            {before && <img className="st-run-bg" src={before} alt="" />}
            <span className="st-run-scan" aria-hidden="true" />
            <div className="st-run-info">
              <b>{status || 'Working…'}</b>
              <span>{elapsed}s</span>
              <Button size="sm" onClick={onCancel}>
                <Square aria-hidden="true" />
                Stop
              </Button>
            </div>
          </div>
        )}

        {phase === 'done' &&
          (compare && canCompare ? (
            <CompareSlider before={before} after={image} onOpen={onOpen} />
          ) : (
            <button type="button" className="st-out-img" onClick={onOpen} aria-label="Open result full screen">
              <img src={image} alt="Generated result" draggable={false} />
            </button>
          ))}

        {phase === 'empty' && (
          <div className="st-out-empty">
            <span className="st-drop-icon">
              <ImageIcon aria-hidden="true" />
            </span>
            <b>Your result appears here</b>
            {missing.length ? <span>Add {missing.join(' and ').toLowerCase()} to start</span> : <span>Ready. Press Generate</span>}
          </div>
        )}

        {phase === 'error' && (
          <div className="st-out-empty st-out-error" role="alert">
            <span className="st-drop-icon">
              <TriangleAlert aria-hidden="true" />
            </span>
            <b>{errorTitle || 'That did not work'}</b>
            <span>{error}</span>
            {errorHint && <small className="st-out-hint">{errorHint}</small>}
            <div className="st-out-actions">
              <Button size="sm" onClick={onRetry}>
                <RotateCcw aria-hidden="true" />
                Try again
              </Button>
              {errorAction}
            </div>
          </div>
        )}
      </div>

      {phase === 'done' && (
        <div className="st-out-bar">
          <Button size="sm" variant="solid" onClick={onDownload}>
            <Download aria-hidden="true" />
            Download
          </Button>
          <Button size="sm" onClick={onOpen}>
            <Expand aria-hidden="true" />
            View
          </Button>
          {onUseAsInput && (
            <Button size="sm" onClick={onUseAsInput} title="Keep going from this result">
              <Upload aria-hidden="true" />
              {useAsLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export default memo(ResultTile);
