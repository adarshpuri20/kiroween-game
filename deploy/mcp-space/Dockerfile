FROM node:24.11.1-slim
# Branch, tag or commit SHA of the public GitHub repository to build.
ARG REPO_REF=main
ENV MCP_HOST=0.0.0.0 MCP_PORT=7860 MCP_CORS_ORIGIN=https://adarshpuri20.github.io
WORKDIR /home/node/app
ADD --chown=1000:1000 https://github.com/adarshpuri20/kiroween-game/archive/${REPO_REF}.tar.gz /tmp/src.tar.gz
RUN tar -xzf /tmp/src.tar.gz --strip-components=1 && rm /tmp/src.tar.gz && chown -R node:node /home/node/app
USER node
RUN npm ci
EXPOSE 7860
CMD ["npm", "run", "mcp:http"]
