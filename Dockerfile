FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PUBLIC_DEMO=1 \
    PORT=8080

RUN apt-get update && apt-get install -y --no-install-recommends \
        gcc \
        make \
        libc6-dev \
        bash \
        coreutils \
        procps \
        gawk \
        grep \
        sed \
        bc \
        findutils \
        diffutils \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python dependencies first for better layer caching.
COPY web/requirements.txt /app/web/requirements.txt
RUN pip install --no-cache-dir -r /app/web/requirements.txt

# Copy project source and build the C99 POSIX Mini Shell binary.
COPY Makefile /app/Makefile
COPY include /app/include
COPY src /app/src
COPY tests /app/tests
COPY docs/manuals /app/docs/manuals
COPY web /app/web

RUN make clean && make

# Run as a non-root user with write access only to runtime sandbox directories.
RUN useradd -m -s /bin/bash oslab \
    && mkdir -p /app/web/demo_sandbox /app/web/workspaces /app/web/linux_playground \
    && chown -R oslab:oslab /app/web/demo_sandbox /app/web/workspaces /app/web/linux_playground

WORKDIR /app/web
USER oslab
EXPOSE 8080

# Must stay single-worker (-w 1) so the in-memory API token stays consistent across requests.
CMD ["sh", "-c", "exec gunicorn -w 1 --threads 16 --timeout 120 --bind 0.0.0.0:${PORT:-8080} app:app"]
