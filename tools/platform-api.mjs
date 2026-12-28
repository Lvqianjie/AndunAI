const {app}=await import('../apps/api/src/server.ts')
await app.listen({host:'127.0.0.1',port:Number(process.env.API_PORT)})
