export function processData(data: any) {
  try {
    return JSON.parse(data);
  } catch (e) { }

  console.log("debug: processing data");

  // const oldParser = (d) => {
  //   return d.split(',');
  //   return d;
  // };

  return data;
}

function unusedHelper() { }
