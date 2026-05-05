import { Box, Text } from "ink";
import React from "react";

export function GpioDisplay({
  pins,
}: {
  pins: { dir: "in" | "out"; state: boolean }[];
}) {
  return (
    <Box height={4} gap={0} flexWrap={"wrap"} flexDirection="row">
      {pins.map((pin, index) => {
        return (
          <Box
            key={index}
            borderStyle={"round"}
            alignItems={"center"}
            justifyContent="center"
            borderColor={pin.state ? "green" : "red"}
            width={5}
            height={3}
          >
            <Text>
              {pin.dir === "in" ? ">" : ""}
              {index.toString(16).padStart(2, "0")}
              {pin.dir === "out" ? ">" : ""}
            </Text>
          </Box>
        );
      })}
    </Box>
  );
}
