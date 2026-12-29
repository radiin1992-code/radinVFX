import assert from 'node:assert/strict';
import { beginDeviceSave, saveBlobToDevice } from '../src/export/roblox/device-save.js';

const pickerCalls = [];
const pickerHost = {
  showSaveFilePicker: options => {
    pickerCalls.push(options);
    return Promise.resolve({
      createWritable: async () => ({
        write: async blob => { pickerCalls.push(blob); },
        close: async () => { pickerCalls.push('closed'); }
      })
    });
  }
};
const request = await beginDeviceSave('Dragon.rbxm', pickerHost);
assert.equal(request.kind, 'picker');
assert.equal(pickerCalls[0].suggestedName, 'Dragon.rbxm');
const blob = new Blob(['real binary bytes']);
const picked = await saveBlobToDevice(blob, 'Dragon.rbxm', request, pickerHost);
assert.deepEqual(picked, { saved: true, method: 'picker' });
assert.equal(pickerCalls[1], blob);
assert.equal(pickerCalls[2], 'closed');

const cancelled = await beginDeviceSave('Dragon.rbxm', {
  showSaveFilePicker: async () => { const error = new Error('cancel'); error.name = 'AbortError'; throw error; }
});
assert.equal(cancelled.kind, 'cancelled');
assert.deepEqual(await saveBlobToDevice(blob, 'Dragon.rbxm', cancelled, {}), { saved: false, method: 'cancelled' });

const downloadEvents = [];
const downloadHost = {
  document: {
    body: { append: link => downloadEvents.push('append') },
    createElement: () => ({ style: {}, click: () => downloadEvents.push('click'), remove: () => downloadEvents.push('remove') })
  },
  URL: { createObjectURL: value => { assert.equal(value, blob); return 'blob:test'; }, revokeObjectURL: url => downloadEvents.push('revoke:'+url) },
  setTimeout: fn => { downloadEvents.push('timer'); }
};
const downloaded = await saveBlobToDevice(blob, 'Dragon.rbxm', { kind: 'download' }, downloadHost);
assert.deepEqual(downloaded, { saved: true, method: 'download' });
assert.deepEqual(downloadEvents.slice(0,3), ['append','click','remove']);
assert.equal(downloadEvents[3], 'timer');

console.log('Android device-save tests passed.');
