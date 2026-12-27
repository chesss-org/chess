@WebSocketGateway()
class Unvalidated {
  @SubscribeMessage('move')
  // ruleid: gateway-without-validation-pipe
  move(@ConnectedSocket() client: Socket, @MessageBody() body: Turn) {
    return body;
  }

  @SubscribeMessage('chat')
  // ruleid: gateway-without-validation-pipe
  async chat(@MessageBody() { text }: Chat): Promise<void> {
    await send(text);
  }

  @UsePipes(new ValidationPipe())
  @SubscribeMessage('join')
  // ok: gateway-without-validation-pipe
  join(@MessageBody() body: Join) {
    return body;
  }

  @SubscribeMessage('leave')
  // ok: gateway-without-validation-pipe
  leave(@ConnectedSocket() client: Socket) {
    return client.id;
  }
}

@WebSocketGateway()
@UsePipes(new ValidationPipe())
export class Validated {
  @SubscribeMessage('move')
  // ok: gateway-without-validation-pipe
  move(@MessageBody() body: Turn) {
    return body;
  }
}

async function raw(prisma: PrismaClient, id: string) {
  // ruleid: prisma-raw-unsafe
  await prisma.$queryRawUnsafe(`SELECT * FROM users WHERE id = '${id}'`);
  // ruleid: prisma-raw-unsafe
  await prisma.$executeRawUnsafe(`DELETE FROM users WHERE id = '${id}'`);
  // ok: prisma-raw-unsafe
  await prisma.$queryRaw`SELECT * FROM users WHERE id = ${id}`;
}
