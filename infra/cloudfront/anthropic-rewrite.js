// CloudFront Function (viewer request) for the static web build: the assistant calls the page makes go to this
// site's own path, /api/anthropic/..., and reach the Anthropic API under /..., so /api/anthropic/v1/messages becomes
// /v1/messages at the origin. Nothing else is changed. The page never names the API host.
function handler(event) {
  var request = event.request;
  var prefix = '/api/anthropic';
  if (request.uri.indexOf(prefix + '/') === 0) {
    request.uri = request.uri.slice(prefix.length);
  }
  return request;
}
