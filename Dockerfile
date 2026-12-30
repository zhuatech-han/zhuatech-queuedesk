# Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
FROM node:24.19.0-alpine
WORKDIR /app
COPY package*.json *.js site.json LICENSE ./
COPY scripts/ scripts/
COPY public/ public/
COPY vendor/ vendor/
COPY test/*.test.js test/
RUN npm run check && mkdir data backups && chown node:node data backups
USER node
ENV CONTAINER_BIND=1
EXPOSE 4321
HEALTHCHECK --interval=20s --timeout=4s --start-period=3s CMD node -e "require('http').get({hostname:'127.0.0.1',port:4321,path:'/health',headers:{Host:process.env.PUBLIC_ORIGIN?new URL(process.env.PUBLIC_ORIGIN).host:'127.0.0.1:4321'}},r=>process.exit(r.statusCode===200?0:1))"
CMD ["node", "server.js"]
