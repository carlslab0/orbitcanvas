// Test host, bundled for Chromium with esbuild. The SDK performs the complete
// initialize handshake, source-window checks and JSON-RPC message dispatch.
import {
  AppBridge, PostMessageTransport, RESOURCE_MIME_TYPE, getToolUiResourceUri,
} from '@modelcontextprotocol/ext-apps/app-bridge';

window.mountStory = async ({ resource, tool, result, args }) => {
  if (getToolUiResourceUri(tool) !== resource.uri || resource.mimeType !== RESOURCE_MIME_TYPE) {
    throw new Error('Tool metadata and the MCP Apps resource do not match.');
  }
  const frame = document.createElement('iframe');
  frame.title = 'Orbit story';
  frame.sandbox = 'allow-scripts';
  frame.style.cssText = 'display:block;border:0;width:100vw;height:100vh';
  document.body.append(frame);

  const bridge = new AppBridge(null, { name: 'Orbit test host', version: '1' },
    { serverTools: {} }, { hostContext: { theme: 'light', displayMode: 'inline' } });
  const state = window.hostState = { ready: false, errors: [] };
  bridge.onerror = error => state.errors.push(error.message);
  bridge.oncalltool = ({ name, arguments: input }) => window.forwardPreview(name, input);
  bridge.oninitialized = async () => {
    try {
      state.app = bridge.getAppVersion();
      await bridge.sendToolInput({ arguments: args });
      await bridge.sendToolResult(result);
      state.ready = true;
    } catch (error) {
      state.errors.push(error.message);
    }
  };

  const peer = frame.contentWindow;
  await bridge.connect(new PostMessageTransport(peer, peer));
  frame.srcdoc = resource.text;
  window.closeStory = async () => {
    await bridge.teardownResource({}, { timeout: 3000 });
    await bridge.close();
    frame.remove();
  };
};
