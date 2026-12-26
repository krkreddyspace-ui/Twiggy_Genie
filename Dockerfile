FROM node:24-alpine
WORKDIR /app
COPY --chown=node:node *.js *.html *.css *.webp package.json ./
COPY --chown=node:node data/*.json ./data/
RUN mkdir /state && chown node:node /state
USER node
ENV DB=/state/twiggy.sqlite PORT=3000
EXPOSE 3000
CMD ["node","server.js"]
