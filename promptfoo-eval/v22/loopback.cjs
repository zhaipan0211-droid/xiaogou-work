// Keep the Promptfoo viewer on this Mac. This CLI version accepts only a port.
const net = require("node:net");
const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function (port,...args) {
  if (typeof port === 'number' && typeof args[0] === 'function')
    return listen.call(this,port,'127.0.0.1',...args);
  return listen.call(this,port,...args);
};
