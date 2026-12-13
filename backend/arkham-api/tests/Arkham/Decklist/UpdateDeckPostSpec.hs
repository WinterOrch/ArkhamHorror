{-# LANGUAGE OverloadedStrings #-}

module Arkham.Decklist.UpdateDeckPostSpec (spec) where

import Api.Handler.Arkham.Decks (UpdateDeckPost (..))
import Arkham.Decklist (ArkhamDBDecklist (..))
import Data.Aeson
import Data.Either (isLeft)
import Data.Map.Strict qualified as Map
import Data.Text (Text)
import Test.Hspec
import Prelude

{- | The body of @PUT /api/v1/arkham/decks/:id@ is exactly name + list: the
@updateDeck@ prefix is stripped by 'aesonOptions', and the source url is not
the client's to carry -- a manual edit detaches the deck from it (D1,
docs/deckbuilder-design/README.md), which the handler enforces by clearing
the stored url.
-}
spec :: Spec
spec = describe "UpdateDeckPost" do
  it "reads name and list from the body's name/list keys" do
    decodeUpdate updateBody \UpdateDeckPost {..} -> do
      updateDeckName `shouldBe` "Roland, revised"
      updateDeckList `shouldBe` editedList

  it "rejects a body without a name" do
    decodeFailure (object ["list" .= editedList])

  it "rejects a body without a list" do
    decodeFailure (object ["name" .= ("Roland, revised" :: Text)])

  it "ignores a stray url key: the edit body carries no source url" do
    decodeUpdate
      ( object
          [ "name" .= ("Roland, revised" :: Text)
          , "list" .= editedList
          , "url" .= ("https://arkhamdb.com/decklist/view/1" :: Text)
          ]
      )
      \UpdateDeckPost {..} -> do
        updateDeckName `shouldBe` "Roland, revised"
        updateDeckList `shouldBe` editedList

decodeUpdate :: Value -> (UpdateDeckPost -> Expectation) -> Expectation
decodeUpdate body k = case eitherDecode (encode body) of
  Left err -> expectationFailure err
  Right post -> k post

decodeFailure :: Value -> Expectation
decodeFailure body =
  (eitherDecode (encode body) :: Either String UpdateDeckPost) `shouldSatisfy` isLeft

updateBody :: Value
updateBody =
  object
    [ "name" .= ("Roland, revised" :: Text)
    , "list" .= editedList
    ]

editedList :: ArkhamDBDecklist
editedList =
  ArkhamDBDecklist
    { slots = Map.singleton "01020" 2
    , sideSlots = mempty
    , investigator_code = "01001"
    , investigator_name = "Roland Banks"
    , meta = Nothing
    , taboo_id = Nothing
    , url = Nothing
    , decklist_id = Nothing
    , decklist_name = Nothing
    }
