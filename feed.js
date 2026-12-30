// Transfer one scratch slab back and forth. The editor retains its source arrays.
function startExport(worker, job) {
  const { lanes } = job;
  const previous = worker.onmessage;
  worker.onmessage = (event) => {
    const { type, buffer, index, at, count } = event.data;
    if (type !== 'source') return previous(event);
    buffer.set(lanes[index].pcm.subarray(at, at + count));
    worker.postMessage({ slab: buffer }, [buffer.buffer]);
  };
  worker.postMessage({
    ...job,
    lanes: lanes.map(({ pcm, ...meta }) => ({ ...meta, sourceLength: pcm.length })),
  });
}
