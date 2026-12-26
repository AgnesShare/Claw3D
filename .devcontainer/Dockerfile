FROM mcr.microsoft.com/devcontainers/javascript-node:24-bookworm
USER root
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends ffmpeg fonts-noto-cjk
USER node
