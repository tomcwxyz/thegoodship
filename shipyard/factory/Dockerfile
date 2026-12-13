FROM mcr.microsoft.com/playwright:v1.64.1-noble
WORKDIR /opt/factory
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 NODE_ENV=production HOME=/tmp
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund --ignore-scripts
COPY protocol.mjs sandbox-runner.mjs ./
USER 1000:1000
ENTRYPOINT ["node","/opt/factory/sandbox-runner.mjs"]
