// CloudFront Function (cloudfront-js-2.0), viewer request on www.microphi.io
// and microphi.io.
// - microphi.io redirects to www.microphi.io (one canonical host for crawlers).
// - The prerender writes every page as <path>/index.html; S3's REST endpoint
//   has no index documents, so /router has to become /router/index.html here.
// scripts/serve-dist.mjs runs this same file for the prerender e2e suite.
var CANONICAL_HOST = 'www.microphi.io';

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- CloudFront calls it
function handler(event) {
  var request = event.request;
  var uri = request.uri;
  var host = request.headers && request.headers.host && request.headers.host.value;

  if (host === 'microphi.io') {
    return {
      statusCode: 301,
      statusDescription: 'Moved Permanently',
      headers: { location: { value: 'https://' + CANONICAL_HOST + uri + query(request.querystring) } },
    };
  }

  if (uri.endsWith('/')) {
    request.uri = uri + 'index.html';
  } else if (uri.slice(uri.lastIndexOf('/') + 1).indexOf('.') === -1) {
    // no extension: a page, not a file
    request.uri = uri + '/index.html';
  }

  return request;
}

// CloudFront hands the query string over parsed: put it back together
function query(querystring) {
  var parts = [];
  for (var name in querystring) {
    var entry = querystring[name];
    var values = entry.multiValue ? entry.multiValue : [entry];
    for (var i = 0; i < values.length; i++) {
      parts.push(values[i].value === '' ? name : name + '=' + values[i].value);
    }
  }
  return parts.length ? '?' + parts.join('&') : '';
}
