import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const CurrentVendor = createParamDecorator(
  (data: string | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const vendor = request.user;
    return data ? vendor?.[data] : vendor;
  },
);
