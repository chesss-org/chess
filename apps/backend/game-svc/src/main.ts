import '@chess/backend-kit/otel';
import { NestFactory } from '@nestjs/core';
import { LoggerService } from '@chess/backend-kit/logger';
import { GameServiceModule } from './transport/game-service.module';
import { connectGrpc } from './transport/grpc-server.config';

async function bootstrap() {
  const app = await NestFactory.create(GameServiceModule, {
    logger: new LoggerService(),
  });
  app.enableShutdownHooks();
  connectGrpc(app);
  await app.startAllMicroservices();
  await app.listen(process.env.HEALTH_PORT ?? 9300);
}
void bootstrap();
