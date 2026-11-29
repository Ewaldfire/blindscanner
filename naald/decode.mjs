// A photographed display or a patterned card can confuse the QR finder.
// Retry in the middle of the frame with a simpler black-and-white image.
export function readQR(image, decode) {
  const {width,height,data} = image;
  const normal = decode(data,width,height);
  if (normal) return normal;
  const size = Math.round(Math.min(width,height)*0.6);
  const left = Math.floor((width-size)/2);
  const top = Math.floor((height-size)/2);
  const mono = new Uint8ClampedArray(size*size*4);
  for (let y=0; y<size; y++) {
    for (let x=0; x<size; x++) {
      const i = ((top+y)*width+left+x)*4;
      const value = (data[i]+2*data[i+1]+data[i+2]) >> 2;
      mono[(y*size+x)*4] = value;
    }
  }
  const threshold = 155;
  for (let i=0; i<mono.length; i+=4) {
    mono[i]=mono[i+1]=mono[i+2]=mono[i]>threshold ? 255 : 0;
    mono[i+3]=255;
  }
  return decode(mono,size,size);
}
