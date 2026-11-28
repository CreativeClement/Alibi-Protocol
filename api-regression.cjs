const assert=require('node:assert/strict');
const handler=require('./api/legal-guidance');
const originalFetch=global.fetch;
async function call({method='POST',headers={},body={state:'UNKNOWN',situation:'traffic stop'}}={}){
  const response={headers:{},statusCode:200,setHeader(k,v){this.headers[k]=v;},status(n){this.statusCode=n;return this;},json(data){this.body=data;return this;}};
  await handler({method,headers:{'content-type':'application/json',...headers},body},response);return response;
}
(async()=>{
  delete process.env.ANTHROPIC_API_KEY;delete process.env.AI_GATEWAY_API_KEY;delete process.env.VERCEL_OIDC_TOKEN;
  assert.equal((await call({method:'DELETE'})).statusCode,405);
  assert.equal((await call({headers:{origin:'https://untrusted.example'}})).statusCode,403);
  assert.equal((await call({body:{state:'UNKNOWN',officerStatement:'x'.repeat(1201)}})).statusCode,400);
  assert.equal((await call()).body.reason,'not_configured');
  process.env.AI_GATEWAY_API_KEY='test-token-not-a-secret';
  global.fetch=async(url,options)=>{
    assert.equal(url,'https://ai-gateway.vercel.sh/v1/chat/completions');
    assert.equal(options.headers.Authorization,'Bearer test-token-not-a-secret');
    assert.ok(JSON.parse(options.body).messages[0].content.includes('not legal advice'));
    return new Response(JSON.stringify({choices:[{message:{content:'General test response'}}]}));
  };
  let result=await call({headers:{'x-real-ip':'192.0.2.1'}});assert.equal(result.body.fallback,false);assert.equal(result.body.guidance,'General test response');assert.ok(!JSON.stringify(result.body).includes('test-token'));
  global.fetch=async()=>new Response('{}',{status:402});
  result=await call({headers:{'x-real-ip':'192.0.2.2'}});assert.equal(result.body.reason,'credits_unavailable');
  global.fetch=async()=>{throw Error('network failure');};
  assert.equal((await call({headers:{'x-real-ip':'192.0.2.3'}})).body.reason,'provider_unavailable');
  for(let i=0;i<5;i++)await call({headers:{'x-real-ip':'192.0.2.4'}});
  assert.equal((await call({headers:{'x-real-ip':'192.0.2.4'}})).statusCode,429);
  delete process.env.AI_GATEWAY_API_KEY;
  global.fetch=async()=>new Response(JSON.stringify({choices:[{message:{content:'OIDC test'}}]}));
  assert.equal((await call({headers:{'x-real-ip':'192.0.2.5','x-vercel-oidc-token':'test-oidc'}})).body.fallback,false);
  console.log('PASS: AI routing, OIDC, validation, origin rejection, missing credentials, provider failures, credit failure, rate limits and no token leakage.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{global.fetch=originalFetch;});
