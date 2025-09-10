# Use an official Node.js runtime as a parent image
FROM node:18

# Set the working directory in the container
WORKDIR /usr/src/app

# Copy the current directory contents into the container at /usr/src/app
COPY . .

# Expose port 20100 to the outside world
EXPOSE 20100

# Start a simple HTTP server to serve the static files
RUN npm install -g http-server

# Command to run the application
CMD ["http-server", "-p", "20100"]